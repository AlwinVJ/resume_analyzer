"""Kept for older scripts: the candidate pool now indexes itself (src/library/store.py).

IndexingService.build_index() forces a full rebuild of the pool index.
"""
from src.library.store import get_library


class IndexingService:

    @classmethod
    def build_index(cls, *args, **kwargs):
        changes = get_library().rebuild()
        resumes = get_library().resumes()
        return {"num_resumes": len(resumes), "num_chunks": sum(len(r.chunks) for r in resumes), **changes}
