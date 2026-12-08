"""Tests for pluggable STORAGE_BACKEND (local & S3), FAISS persistence, lazy init, and resource limits."""
from datetime import datetime, timezone
import io

import faiss
import pytest
from fastapi.testclient import TestClient

import api.main as main
from configs.settings import Settings
from src.library.store import ResumeLibrary, set_library
from src.schemas.errors import InvalidInputError, ServerBusyError
from src.storage.provider import S3StorageProvider
from tests.test_analysis_units import make_pdf
from tests.test_pool import DATA, FakeModel, JAVA


class _FakeBody:
    def __init__(self, data: bytes):
        self._buf = io.BytesIO(data)

    def read(self) -> bytes:
        return self._buf.read()

    def close(self) -> None:
        self._buf.close()


class _ClientError(Exception):
    def __init__(self, code: str = "NoSuchKey", status: int = 404):
        super().__init__(code)
        self.response = {"Error": {"Code": code}, "ResponseMetadata": {"HTTPStatusCode": status}}


class _MemoryS3Client:
    def __init__(self):
        self.objects: dict[tuple[str, str], tuple[bytes, datetime]] = {}
        self.buckets: set[str] = {"resume-bucket"}

    def head_bucket(self, Bucket: str):
        if Bucket not in self.buckets:
            raise _ClientError("NoSuchBucket", 404)

    def list_objects_v2(self, Bucket: str, Prefix: str = "", ContinuationToken=None):
        contents = [
            {"Key": key, "Size": len(payload), "LastModified": modified}
            for (bucket, key), (payload, modified) in sorted(self.objects.items())
            if bucket == Bucket and key.startswith(Prefix)
        ]
        return {"Contents": contents, "IsTruncated": False}

    def head_object(self, Bucket: str, Key: str):
        item = self.objects.get((Bucket, Key))
        if item is None:
            raise _ClientError("404", 404)
        payload, modified = item
        return {"ContentLength": len(payload), "LastModified": modified}

    def get_object(self, Bucket: str, Key: str):
        item = self.objects.get((Bucket, Key))
        if item is None:
            raise _ClientError("NoSuchKey", 404)
        return {"Body": _FakeBody(item[0])}

    def put_object(self, Bucket: str, Key: str, Body: bytes, ContentType: str = ""):
        self.objects[(Bucket, Key)] = (bytes(Body), datetime.now(timezone.utc))

    def delete_object(self, Bucket: str, Key: str):
        self.objects.pop((Bucket, Key), None)


def test_ensure_storage_dirs_creates_layout_and_sets_hf_home(tmp_path, monkeypatch):
    monkeypatch.delenv("HF_HOME", raising=False)
    storage_root = tmp_path / "persistent_data"
    cfg = Settings(STORAGE_DIR=storage_root)
    cfg.ensure_storage_dirs()

    assert cfg.RESUMES_DIR == storage_root / "resumes"
    assert cfg.INDEXES_DIR == storage_root / "indexes"
    assert cfg.METADATA_DIR == storage_root / "metadata"
    assert cfg.HF_CACHE_DIR == storage_root / "cache" / "huggingface"
    for folder in (cfg.RESUMES_DIR, cfg.INDEXES_DIR, cfg.METADATA_DIR, cfg.CACHE_DIR, cfg.HF_CACHE_DIR):
        assert folder.is_dir()
    assert cfg.is_storage_ready() is True


def test_production_rejects_silent_ephemeral_fallback(tmp_path, monkeypatch):
    monkeypatch.delenv("STORAGE_DIR", raising=False)
    monkeypatch.delenv("DATA_DIR", raising=False)
    cfg = Settings(ENVIRONMENT="production", STORAGE_BACKEND="local", STORAGE_DIR=tmp_path / "fallback")
    with pytest.raises(RuntimeError, match="STORAGE_BACKEND='s3'"):
        cfg.ensure_storage_dirs()


def test_default_library_persists_resumes_metadata_embeddings_and_faiss(tmp_path, monkeypatch):
    storage_root = tmp_path / "var_data"
    cfg = Settings(STORAGE_DIR=storage_root)
    cfg.ensure_storage_dirs()

    monkeypatch.setattr("src.library.store.settings", cfg)
    set_library(None)

    lib = ResumeLibrary(model=FakeModel())
    resume, already = lib.add(make_pdf(JAVA), "Arjun_Nair_Backend.pdf")
    assert already is False
    assert (storage_root / "resumes" / "Arjun_Nair_Backend.pdf").is_file()
    assert (storage_root / "metadata" / "library.json").is_file()
    assert (storage_root / "indexes" / "embeddings.npz").is_file()
    assert (storage_root / "indexes" / "faiss_index.bin").is_file()

    idx = faiss.read_index(str(storage_root / "indexes" / "faiss_index.bin"))
    assert idx.ntotal == len(resume.chunks)

    fresh_model = FakeModel()
    reloaded = ResumeLibrary(model=fresh_model)
    changes = reloaded.sync()
    assert changes == {"added": 0, "updated": 0, "removed": 0, "errors": 0}
    assert fresh_model.encoded == 0
    assert len(reloaded.resumes()) == 1
    assert reloaded._faiss_index is not None and reloaded._faiss_index.ntotal == len(resume.chunks)


def test_s3_storage_provider_persists_across_recreation(tmp_path, monkeypatch):
    s3_client = _MemoryS3Client()
    provider = S3StorageProvider(
        bucket="resume-bucket",
        access_key_id="test",
        secret_access_key="secret",
        prefix="prod-pool",
        client=s3_client,
    )
    assert provider.health_check() is True

    lib1 = ResumeLibrary(storage_dir=tmp_path / "scratch1", model=FakeModel(), storage_provider=provider)
    resume, already = lib1.add(make_pdf(JAVA), "Arjun_Nair_S3.pdf")
    assert already is False
    assert ("resume-bucket", "prod-pool/resumes/Arjun_Nair_S3.pdf") in s3_client.objects
    assert ("resume-bucket", "prod-pool/metadata/library.json") in s3_client.objects
    assert ("resume-bucket", "prod-pool/indexes/embeddings.npz") in s3_client.objects
    assert ("resume-bucket", "prod-pool/indexes/faiss_index.bin") in s3_client.objects

    # Recreate library with fresh local scratch dir (simulates ephemeral container replacement)
    fresh_model = FakeModel()
    lib2 = ResumeLibrary(storage_dir=tmp_path / "scratch2", model=fresh_model, storage_provider=provider)
    changes = lib2.sync()
    assert changes == {"added": 0, "updated": 0, "removed": 0, "errors": 0}
    assert fresh_model.encoded == 0
    assert len(lib2.resumes()) == 1
    assert lib2.read_pdf(resume.resume_id)[1] == "Arjun_Nair_S3.pdf"

    lib2.delete(resume.resume_id)
    assert ("resume-bucket", "prod-pool/resumes/Arjun_Nair_S3.pdf") not in s3_client.objects
    assert ("resume-bucket", "prod-pool/indexes/faiss_index.bin") not in s3_client.objects


def test_corrupted_faiss_index_recovers_from_embeddings_without_reembedding(tmp_path, monkeypatch):
    storage_root = tmp_path / "var_data"
    cfg = Settings(STORAGE_DIR=storage_root)
    cfg.ensure_storage_dirs()
    monkeypatch.setattr("src.library.store.settings", cfg)

    lib = ResumeLibrary(model=FakeModel())
    resume, _ = lib.add(make_pdf(DATA), "Meera_Thomas.pdf")

    faiss_path = storage_root / "indexes" / "faiss_index.bin"
    faiss_path.write_bytes(b"corrupted-faiss-bytes")

    fresh_model = FakeModel()
    reloaded = ResumeLibrary(model=fresh_model)
    changes = reloaded.sync()
    assert changes == {"added": 0, "updated": 0, "removed": 0, "errors": 0}
    assert fresh_model.encoded == 0
    assert faiss.read_index(str(faiss_path)).ntotal == len(resume.chunks)


def test_pool_limit_rejects_excess_resumes(tmp_path, monkeypatch):
    storage_root = tmp_path / "var_data"
    cfg = Settings(STORAGE_DIR=storage_root, MAX_POOL_RESUMES=1)
    cfg.ensure_storage_dirs()
    monkeypatch.setattr("src.library.store.settings", cfg)

    lib = ResumeLibrary(model=FakeModel())
    lib.add(make_pdf(JAVA), "First.pdf")
    with pytest.raises(InvalidInputError, match="limit of 1 resumes"):
        lib.add(make_pdf(DATA), "Second.pdf")


def test_inference_guard_returns_503_when_busy(monkeypatch):
    class _LockedSemaphore:
        def acquire(self, timeout=None):
            return False

        def release(self):
            pass

    monkeypatch.setattr(main, "_inference_semaphore", _LockedSemaphore())
    with pytest.raises(ServerBusyError) as exc_info:
        main._run_with_inference_guard(lambda: None)
    assert exc_info.value.http_status == 503
    assert exc_info.value.retry_after == 5


def test_ready_reports_lazy_model_state(tmp_path, monkeypatch):
    cfg = Settings(STORAGE_DIR=tmp_path / "lazy_storage", WARM_UP_ON_START=False)
    cfg.ensure_storage_dirs()
    monkeypatch.setattr(main, "settings", cfg)
    monkeypatch.setattr(main, "_lifespan_started", True)
    monkeypatch.setattr(main, "_warm_up_state", "skipped")

    res = TestClient(main.app).get("/ready")
    assert res.status_code == 200
    body = res.json()
    assert body["model_init"] == "lazy"
    assert body["storage_backend"] == "local"
