"""The candidate pool: every PDF in configured storage, indexed automatically.

sync() runs before every screening (and on upload/listing). It compares stored PDFs with what
is indexed, using file size + modification time and a SHA-256 of the content, and only
re-reads and re-embeds new or changed PDFs; deleted files are dropped. Nothing has to be
rebuilt by hand.

Storage layout (local STORAGE_DIR or S3-compatible bucket prefix):
    resumes/*.pdf             uploaded and pool candidate resume PDFs
    metadata/library.json     resumes (text, sections, status) and their chunks
    indexes/embeddings.npz    one float32 array of chunk embeddings per resume (no pickle)
    indexes/faiss_index.bin   FAISS IndexFlatL2 over all indexed chunk embeddings
If the embedding model or chunk size changes, everything is re-embedded once.
"""
import gc
import hashlib
import io
import json
import re
import threading
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path

import faiss
import numpy as np

from configs.settings import settings
from src.analysis.pdf_text import extract_pdf_text
from src.parsers.resume_parser import ResumeParser
from src.rag.chunking import split_text
from src.rag.schemas import Chunk
from src.schemas.errors import AppError, InvalidInputError, NotFoundError
from src.storage.provider import LocalStorageProvider, StorageProvider, StoredObjectInfo, create_storage_provider
from src.utils.logger import logger

FORMAT_VERSION = 1


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


_NAME_LINE = re.compile(r"^[A-Z][A-Za-z.'\-]+(?: [A-Z][A-Za-z.'\-]+){1,3}$")


def guess_candidate_name(text: str, file_name: str) -> str:
    """First line if it looks like a person's name, otherwise the file name without 'Resume'/'CV'."""
    first = next((line.strip() for line in (text or "").splitlines() if line.strip()), "")
    if _NAME_LINE.match(first) and not re.search(r"(?i)resume|curriculum|vitae|profile", first):
        return first.title() if first.isupper() else first
    stem = re.sub(r"(?i)[_\-\s]*(resume|cv)\b.*$", "", Path(file_name).stem)
    stem = re.sub(r"[_\-]+", " ", stem).strip()
    return stem.title() if stem else Path(file_name).stem


def safe_file_name(name: str) -> str:
    stem = re.sub(r"[^A-Za-z0-9._\- ]+", "", Path(name or "resume").stem).strip(" .") or "resume"
    return f"{stem[:80]}.pdf"


@dataclass
class LibraryResume:
    resume_id: str                 # first 16 hex chars of the content hash
    file_name: str
    sha256: str
    size: int
    mtime: float
    status: str = "ok"             # ok | error | duplicate
    error: str | None = None
    candidate_name: str = ""
    pages: int = 0
    text: str = ""
    sections: dict = field(default_factory=dict)
    indexed_at: str = ""
    chunks: list = field(default_factory=list)   # [{"section", "chunk_index", "text"}]

    def summary(self) -> dict:
        return {
            "resume_id": self.resume_id, "file_name": self.file_name,
            "candidate_name": self.candidate_name, "status": self.status, "error": self.error,
            "pages": self.pages, "file_size": self.size, "uploaded_at": self.indexed_at,
            "chunks": len(self.chunks), "sections": list(self.sections),
        }

    def chunk_objects(self) -> list[Chunk]:
        return [Chunk(chunk_id=i, text=c["text"], section=c["section"], source_file=self.file_name,
                      chunk_index=c["chunk_index"], resume_id=self.resume_id)
                for i, c in enumerate(self.chunks)]


class ResumeLibrary:
    def __init__(self, directory=None, storage_dir=None, model=None, storage_provider: StorageProvider | None = None):
        if storage_provider is not None:
            self.provider = storage_provider
            self.directory = Path(directory or settings.RESUMES_DIR)
            self.storage = Path(storage_dir or settings.effective_storage_dir)
            self.metadata_dir = self.storage
            self.index_dir = self.storage
        elif directory is not None or storage_dir is not None:
            self.directory = Path(directory or settings.RESUMES_DIR)
            self.storage = Path(storage_dir or settings.effective_storage_dir)
            self.metadata_dir = self.storage if storage_dir is not None else Path(settings.METADATA_DIR)
            self.index_dir = self.storage if storage_dir is not None else Path(settings.INDEXES_DIR)
            self.provider = LocalStorageProvider(
                resumes_dir=self.directory,
                metadata_dir=self.metadata_dir,
                index_dir=self.index_dir,
            )
        else:
            self.directory = Path(settings.RESUMES_DIR)
            self.storage = Path(settings.effective_storage_dir)
            self.metadata_dir = Path(settings.METADATA_DIR)
            self.index_dir = Path(settings.INDEXES_DIR)
            self.provider = create_storage_provider(settings)

        self._model = model
        self._lock = threading.RLock()
        self._resumes: dict[str, LibraryResume] = {}      # by file name
        self._vectors: dict[str, np.ndarray] = {}          # by resume_id
        self._faiss_index = None
        self._loaded = False

    # ---------- model ----------
    @property
    def model(self):
        if self._model is None:
            from src.rag.embedding import get_embedding_model
            self._model = get_embedding_model()
        return self._model

    def _signature(self) -> dict:
        return {"version": FORMAT_VERSION, "model": settings.EMBEDDING_MODEL,
                "chunk_tokens": settings.RESUME_CHUNK_TOKENS}

    def _build_faiss_index(self):
        ordered = sorted(
            (r for r in self._resumes.values() if r.status == "ok"),
            key=lambda r: r.file_name.lower(),
        )
        vecs = [
            np.asarray(self._vectors[r.resume_id], dtype="float32")
            for r in ordered
            if r.resume_id in self._vectors and np.asarray(self._vectors[r.resume_id]).size > 0
        ]
        if not vecs:
            return None, 0
        matrix = np.vstack(vecs).astype("float32")
        from src.rag.indexing import VectorIndex
        vi = VectorIndex(matrix.shape[1])
        vi.add_embeddings(matrix)
        return vi, int(matrix.shape[0])

    # ---------- persistence ----------
    def _load(self) -> None:
        if self._loaded:
            return
        self._loaded = True
        raw_meta = self.provider.read_metadata()
        if not raw_meta:
            return
        try:
            meta = json.loads(raw_meta.decode("utf-8"))
            if meta.get("signature") != self._signature():
                logger.info("Embedding model or chunk size changed; the pool will be re-indexed")
                return
            raw_vec = self.provider.read_embeddings()
            if raw_vec:
                with np.load(io.BytesIO(raw_vec), allow_pickle=False) as vec_file:
                    vectors = {k: np.asarray(vec_file[k], dtype="float32") for k in vec_file.files}
            else:
                vectors = {}

            expected_ntotal = 0
            for item in meta.get("resumes", []):
                resume = LibraryResume(**item)
                if resume.status == "ok":
                    vec = vectors.get(resume.resume_id)
                    if vec is None or vec.ndim != 2 or vec.shape[0] != len(resume.chunks):
                        logger.warning("Incomplete embedding cache for %s; entry will be re-indexed", resume.file_name)
                        continue
                    self._vectors[resume.resume_id] = vec
                    expected_ntotal += int(vec.shape[0])
                self._resumes[resume.file_name] = resume

            self._load_or_repair_faiss(expected_ntotal)
        except Exception as e:
            logger.warning("Could not read the saved index (%s); the pool will be re-indexed", e)
            self._resumes, self._vectors, self._faiss_index = {}, {}, None

    def _load_or_repair_faiss(self, expected_ntotal: int) -> None:
        if expected_ntotal == 0:
            self._faiss_index = None
            return
        raw_faiss = self.provider.read_faiss_index()
        if raw_faiss:
            try:
                index = faiss.deserialize_index(np.frombuffer(raw_faiss, dtype="uint8"))
                if index.ntotal == expected_ntotal:
                    self._faiss_index = index
                    return
                logger.warning(
                    "FAISS index count mismatch (expected %d, found %d); rebuilding FAISS index from cached embeddings",
                    expected_ntotal, index.ntotal,
                )
            except Exception as e:
                logger.warning("Could not load FAISS index (%s); rebuilding from cached embeddings", e)
        vi, _ = self._build_faiss_index()
        if vi is not None:
            self.provider.write_faiss_index(faiss.serialize_index(vi.index).tobytes())
            self._faiss_index = vi.index

    def _save(self) -> None:
        vi, ntotal = self._build_faiss_index()
        meta = {
            "signature": self._signature(),
            "saved_at": _now(),
            "faiss_ntotal": ntotal,
            "resumes": [asdict(r) for r in self._resumes.values()],
        }
        vec_buf = io.BytesIO()
        if self._vectors:
            np.savez(vec_buf, **self._vectors)
        else:
            np.savez(vec_buf, _empty=np.zeros((0, 1)))
        self.provider.write_embeddings(vec_buf.getvalue())
        if vi is not None:
            self.provider.write_faiss_index(faiss.serialize_index(vi.index).tobytes())
            self._faiss_index = vi.index
        else:
            self.provider.delete_faiss_index()
            self._faiss_index = None
        self.provider.write_metadata(json.dumps(meta, ensure_ascii=False).encode("utf-8"))
        gc.collect()

    # ---------- indexing ----------
    def _index_file(self, info: StoredObjectInfo, data: bytes, sha: str) -> LibraryResume:
        resume = LibraryResume(resume_id=sha[:16], file_name=info.name, sha256=sha,
                               size=info.size, mtime=info.mtime, indexed_at=_now())
        try:
            text, pages = extract_pdf_text(data, info.name)
        except AppError as e:
            resume.status, resume.error = "error", e.message
            return resume
        sections = ResumeParser.parse(text)
        if not any(sections.values()):
            sections = {"resume": text}
        count = self.model.count_tokens
        chunks = [{"section": section, "chunk_index": i, "text": chunk}
                  for section, content in sections.items() if content
                  for i, chunk in enumerate(split_text(content, count, settings.RESUME_CHUNK_TOKENS))]
        resume.text, resume.pages, resume.sections, resume.chunks = text, pages, sections, chunks
        resume.candidate_name = guess_candidate_name(text, info.name)
        self._vectors[resume.resume_id] = self.model.encode([c["text"] for c in chunks])
        return resume

    def sync(self) -> dict:
        """Bring the index in line with stored resumes. Returns counts of what changed."""
        with self._lock:
            self._load()
            files = {info.name: info for info in self.provider.list_resumes()}
            changes = {"added": 0, "updated": 0, "removed": 0, "errors": 0}

            for name in [n for n in self._resumes if n not in files]:
                old = self._resumes.pop(name)
                if not any(r.resume_id == old.resume_id for r in self._resumes.values()):
                    self._vectors.pop(old.resume_id, None)
                changes["removed"] += 1

            seen_ids = {r.resume_id: r.file_name for r in self._resumes.values() if r.status == "ok"}
            for name, info in files.items():
                known = self._resumes.get(name)
                if known and known.size == info.size and known.mtime == info.mtime:
                    continue
                data = self.provider.read_resume(name)
                sha = _sha256(data)
                if known and known.sha256 == sha:
                    known.mtime = info.mtime
                    continue
                if known and known.status == "ok":
                    self._vectors.pop(known.resume_id, None)
                    seen_ids.pop(known.resume_id, None)
                owner = seen_ids.get(sha[:16])
                if owner and owner != name:
                    resume = LibraryResume(resume_id=sha[:16], file_name=name, sha256=sha, size=info.size,
                                           mtime=info.mtime, status="duplicate", indexed_at=_now(),
                                           error=f"Same content as {owner}; not ranked twice.")
                else:
                    resume = self._index_file(info, data, sha)
                    if resume.status == "ok":
                        seen_ids[resume.resume_id] = name
                changes["updated" if known else "added"] += 1
                changes["errors"] += resume.status == "error"
                self._resumes[name] = resume

            if any(changes[k] for k in ("added", "updated", "removed")):
                logger.info("Candidate pool re-indexed: %s", changes)
                self._save()
            return changes

    def rebuild(self) -> dict:
        with self._lock:
            self._resumes, self._vectors, self._faiss_index, self._loaded = {}, {}, None, True
            return self.sync()

    # ---------- queries ----------
    def resumes(self, include_errors: bool = False) -> list[LibraryResume]:
        with self._lock:
            self._load()
            items = sorted(self._resumes.values(), key=lambda r: r.file_name.lower())
            return items if include_errors else [r for r in items if r.status == "ok"]

    def vectors(self, resume_id: str) -> np.ndarray:
        with self._lock:
            return self._vectors[resume_id]

    def get(self, resume_id: str) -> LibraryResume:
        with self._lock:
            self.sync()
            for resume in self._resumes.values():
                if resume.resume_id == resume_id and resume.status != "duplicate":
                    return resume
        raise NotFoundError("That resume is not in the candidate pool.")

    def read_pdf(self, resume_id: str) -> tuple[bytes, str]:
        resume = self.get(resume_id)
        return self.provider.read_resume(resume.file_name), resume.file_name

    # ---------- changes from the API ----------
    def add(self, data: bytes, file_name: str) -> tuple[LibraryResume, bool]:
        """Save an uploaded PDF into the pool and index it. Returns (resume, already_there)."""
        extract_pdf_text(data, file_name)               # reject bad files before saving anything
        sha = _sha256(data)
        with self._lock:
            self.sync()
            for resume in self._resumes.values():
                if resume.sha256 == sha and resume.status == "ok":
                    return resume, True
            active_count = sum(1 for r in self._resumes.values() if r.status == "ok")
            if active_count >= settings.MAX_POOL_RESUMES:
                raise InvalidInputError(
                    f"The candidate pool has reached the limit of {settings.MAX_POOL_RESUMES} resumes. "
                    "Remove an older resume before adding a new one."
                )
            name = safe_file_name(file_name)
            stem, n = name[:-4], 2
            while self.provider.resume_exists(name):
                name = f"{stem}_{n}.pdf"
                n += 1
            self.provider.write_resume(name, data)
            self.sync()
            return self._resumes[name], False

    def delete(self, resume_id: str) -> None:
        with self._lock:
            resume = self.get(resume_id)
            self.provider.delete_resume(resume.file_name)
            for name in [n for n, r in self._resumes.items() if r.resume_id == resume_id]:
                self._resumes.pop(name)
            self._vectors.pop(resume_id, None)
            self._save()


_library = None
_library_lock = threading.Lock()


def get_library() -> ResumeLibrary:
    global _library
    if _library is None:
        with _library_lock:
            if _library is None:
                _library = ResumeLibrary()
    return _library


def set_library(library) -> None:
    global _library
    with _library_lock:
        _library = library
