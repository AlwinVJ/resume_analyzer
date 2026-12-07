"""How well a resume covers a job description, used by /analyze and the Candidate Pool.

The JD is split into chunks; each JD chunk is matched to its most similar resume chunk
(cosine similarity of normalised embeddings), and the best matches are averaged:
"how much of the job description is covered somewhere in the resume". Every part of the
JD counts, so no keyword list can discard it.
"""
import numpy as np

from configs.settings import settings
from src.rag.chunking import approx_tokens, split_text


def jd_chunks(jd_text: str, count_tokens=approx_tokens) -> list[str]:
    return split_text(jd_text, count_tokens, max_tokens=settings.JD_CHUNK_TOKENS)


def normalise(vectors) -> np.ndarray:
    vectors = np.asarray(vectors, dtype="float32")
    return vectors / (np.linalg.norm(vectors, axis=1, keepdims=True) + 1e-12)


def coverage(jd_vecs: np.ndarray, resume_vecs: np.ndarray) -> float:
    """Mean over JD chunks of the best cosine similarity with any resume chunk."""
    if len(jd_vecs) == 0 or len(resume_vecs) == 0:
        return 0.0
    return float((jd_vecs @ resume_vecs.T).max(axis=1).mean())


def scale(raw: float) -> float:
    """Map raw cosine onto 0..1 between SEMANTIC_SIM_FLOOR and SEMANTIC_SIM_CEILING."""
    floor, ceiling = settings.SEMANTIC_SIM_FLOOR, settings.SEMANTIC_SIM_CEILING
    return float(min(max((raw - floor) / (ceiling - floor), 0.0), 1.0))
