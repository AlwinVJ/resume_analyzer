"""Tests for centralized STORAGE_DIR persistent storage, FAISS persistence, and recovery."""
import faiss
import pytest

from configs.settings import Settings
from src.library.store import ResumeLibrary, set_library
from tests.test_analysis_units import make_pdf
from tests.test_pool import DATA, FakeModel, JAVA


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


def test_production_requires_explicit_storage_dir(tmp_path, monkeypatch):
    monkeypatch.delenv("STORAGE_DIR", raising=False)
    monkeypatch.delenv("DATA_DIR", raising=False)
    cfg = Settings(ENVIRONMENT="production", STORAGE_DIR=tmp_path / "fallback")
    with pytest.raises(RuntimeError, match="STORAGE_DIR"):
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

    # Restart simulation: fresh ResumeLibrary reads persisted index without re-encoding
    fresh_model = FakeModel()
    reloaded = ResumeLibrary(model=fresh_model)
    changes = reloaded.sync()
    assert changes == {"added": 0, "updated": 0, "removed": 0, "errors": 0}
    assert fresh_model.encoded == 0
    assert len(reloaded.resumes()) == 1
    assert reloaded._faiss_index is not None and reloaded._faiss_index.ntotal == len(resume.chunks)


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


def test_delete_removes_pdf_and_cleans_indexes(tmp_path, monkeypatch):
    storage_root = tmp_path / "var_data"
    cfg = Settings(STORAGE_DIR=storage_root)
    cfg.ensure_storage_dirs()
    monkeypatch.setattr("src.library.store.settings", cfg)

    lib = ResumeLibrary(model=FakeModel())
    resume, _ = lib.add(make_pdf(JAVA), "Delete_Me.pdf")
    assert (storage_root / "resumes" / "Delete_Me.pdf").exists()
    assert (storage_root / "indexes" / "faiss_index.bin").exists()

    lib.delete(resume.resume_id)
    assert not (storage_root / "resumes" / "Delete_Me.pdf").exists()
    assert not (storage_root / "indexes" / "faiss_index.bin").exists()
    assert len(lib.resumes()) == 0
