"""The candidate pool: every PDF in STORAGE_DIR/resumes (or RESUME_LIBRARY_DIR), indexed automatically.

sync() runs before every screening (and at startup). It compares the folder with what is
indexed, using file size + modification time and a SHA-256 of the content, and only
re-reads and re-embeds new or changed PDFs; deleted files are dropped. Nothing has to be
rebuilt by hand.

Storage layout (under STORAGE_DIR by default, or an explicit storage_dir in tests):
    resumes/*.pdf             uploaded and pool candidate resume PDFs
    metadata/library.json     resumes (text, sections, status) and their chunks
    indexes/embeddings.npz    one float32 array of chunk embeddings per resume (no pickle)
    indexes/faiss_index.bin   FAISS IndexFlatL2 over all indexed chunk embeddings
If the embedding model or chunk size changes, everything is re-embedded once.
"""
import hashlib
import json
import os
import re
import threading
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

from configs.settings import settings
from src.analysis.pdf_text import extract_pdf_text
from src.parsers.resume_parser import ResumeParser
from src.rag.chunking import split_text
from src.rag.schemas import Chunk
from src.schemas.errors import AppError, NotFoundError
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
    def __init__(self, directory=None, storage_dir=None, model=None):
        self.directory = Path(directory or settings.RESUMES_DIR)
        if storage_dir is not None:
            self.storage = Path(storage_dir)
            self.metadata_dir = self.storage
            self.index_dir = self.storage
        else:
            self.storage = Path(settings.effective_storage_dir)
            self.metadata_dir = Path(settings.METADATA_DIR)
            self.index_dir = Path(settings.INDEXES_DIR)
        self._model = model
        self._lock = threading.RLock()
        self._resumes: dict[str, LibraryResume] = {}      # by file name
        self._vectors: dict[str, np.ndarray] = {}          # by resume_id
        self._faiss_index = None
        self._loaded = False

    @property
    def _meta_path(self) -> Path:
        return self.metadata_dir / "library.json"

    @property
    def _vec_path(self) -> Path:
        return self.index_dir / "embeddings.npz"

    @property
    def _faiss_path(self) -> Path:
        return self.index_dir / "faiss_index.bin"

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
        if not self._meta_path.exists():
            return
        try:
            meta = json.loads(self._meta_path.read_text(encoding="utf-8"))
            if meta.get("signature") != self._signature():
                logger.info("Embedding model or chunk size changed; the pool will be re-indexed")
                return
            if self._vec_path.exists():
                with np.load(self._vec_path, allow_pickle=False) as vec_file:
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
        if self._faiss_path.exists():
            try:
                from src.rag.indexing import VectorIndex
                vi = VectorIndex(1)
                vi.load_index(self._faiss_path)
                if vi.index.ntotal == expected_ntotal:
                    self._faiss_index = vi.index
                    return
                logger.warning(
                    "FAISS index count mismatch (expected %d, found %d); rebuilding FAISS index from cached embeddings",
                    expected_ntotal, vi.index.ntotal,
                )
            except Exception as e:
                logger.warning("Could not load FAISS index (%s); rebuilding from cached embeddings", e)
        vi, _ = self._build_faiss_index()
        if vi is not None:
            self.index_dir.mkdir(parents=True, exist_ok=True)
            vi.save_index(self._faiss_path)
            self._faiss_index = vi.index

    def _save(self) -> None:
        self.metadata_dir.mkdir(parents=True, exist_ok=True)
        self.index_dir.mkdir(parents=True, exist_ok=True)
        vi, ntotal = self._build_faiss_index()
        meta = {
            "signature": self._signature(),
            "saved_at": _now(),
            "faiss_ntotal": ntotal,
            "resumes": [asdict(r) for r in self._resumes.values()],
        }
        tmp_meta = self.metadata_dir / "library.json.tmp"
        tmp_meta.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
        tmp_vec = self.index_dir / "embeddings.tmp.npz"
        np.savez(tmp_vec, **self._vectors) if self._vectors else np.savez(tmp_vec, _empty=np.zeros((0, 1)))
        os.replace(tmp_vec, self._vec_path)
        if vi is not None:
            vi.save_index(self._faiss_path)
            self._faiss_index = vi.index
        else:
            self._faiss_path.unlink(missing_ok=True)
            self._faiss_index = None
        os.replace(tmp_meta, self._meta_path)

    # ---------- indexing ----------
    def _index_file(self, path: Path, data: bytes, sha: str, stat) -> LibraryResume:
        resume = LibraryResume(resume_id=sha[:16], file_name=path.name, sha256=sha,
                               size=stat.st_size, mtime=stat.st_mtime, indexed_at=_now())
        try:
            text, pages = extract_pdf_text(data, path.name)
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
        resume.candidate_name = guess_candidate_name(text, path.name)
        self._vectors[resume.resume_id] = self.model.encode([c["text"] for c in chunks])
        return resume

    def sync(self) -> dict:
        """Bring the index in line with the folder. Returns counts of what changed."""
        with self._lock:
            self._load()
            self.directory.mkdir(parents=True, exist_ok=True)
            files = {p.name: p for p in sorted(self.directory.glob("*.pdf")) if p.is_file()}
            changes = {"added": 0, "updated": 0, "removed": 0, "errors": 0}

            for name in [n for n in self._resumes if n not in files]:
                old = self._resumes.pop(name)
                if not any(r.resume_id == old.resume_id for r in self._resumes.values()):
                    self._vectors.pop(old.resume_id, None)
                changes["removed"] += 1

            seen_ids = {r.resume_id: r.file_name for r in self._resumes.values() if r.status == "ok"}
            for name, path in files.items():
                stat = path.stat()
                known = self._resumes.get(name)
                if known and known.size == stat.st_size and known.mtime == stat.st_mtime:
                    continue
                data = path.read_bytes()
                sha = _sha256(data)
                if known and known.sha256 == sha:
                    known.mtime = stat.st_mtime
                    continue
                if known and known.status == "ok":
                    self._vectors.pop(known.resume_id, None)
                    seen_ids.pop(known.resume_id, None)
                owner = seen_ids.get(sha[:16])
                if owner and owner != name:
                    resume = LibraryResume(resume_id=sha[:16], file_name=name, sha256=sha, size=stat.st_size,
                                           mtime=stat.st_mtime, status="duplicate", indexed_at=_now(),
                                           error=f"Same content as {owner}; not ranked twice.")
                else:
                    resume = self._index_file(path, data, sha, stat)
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
            self._resumes, self._vectors, self._loaded = {}, {}, True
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
        path = self.directory / resume.file_name
        if not path.exists():
            raise NotFoundError("The resume file is no longer in the candidate pool.")
        return path.read_bytes(), resume.file_name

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
            name = safe_file_name(file_name)
            stem, n = name[:-4], 2
            while (self.directory / name).exists():
                name = f"{stem}_{n}.pdf"
                n += 1
            (self.directory / name).write_bytes(data)
            self.sync()
            return self._resumes[name], False

    def delete(self, resume_id: str) -> None:
        with self._lock:
            resume = self.get(resume_id)
            path = self.directory / resume.file_name
            if path.exists():
                path.unlink()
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
