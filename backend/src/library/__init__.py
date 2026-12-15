"""The candidate pool: resumes in RESUME_LIBRARY_DIR, indexed automatically (see store.py)."""
from src.library.store import LibraryResume, ResumeLibrary, get_library

__all__ = ["LibraryResume", "ResumeLibrary", "get_library"]
