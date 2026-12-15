"""Semantic similarity between one resume and a JD for /analyze (see src/rag/coverage.py).

Both texts are split with the same token-aware chunker the Candidate Pool uses, so a long
section is never cut off at the model's 256-token limit.
"""
import threading

from src.rag.chunking import approx_tokens, split_text
from src.rag.coverage import coverage, jd_chunks, normalise, scale  # noqa: F401  (scale re-exported)
from configs.settings import settings
from src.schemas.errors import ModelUnavailableError


class SemanticScorer:
    def __init__(self, encode=None, count_tokens=None):
        """encode / count_tokens: optional replacements (tests pass fakes). By default the
        shared embedding model is used."""
        self._encode = encode
        self._count_tokens = count_tokens
        self._lock = threading.Lock()

    def _model_functions(self):
        if self._encode is None:
            with self._lock:
                if self._encode is None:
                    try:
                        from src.rag.embedding import get_embedding_model
                        model = get_embedding_model()
                    except Exception as e:
                        raise ModelUnavailableError(
                            "The embedding model could not be loaded. On first use it is downloaded "
                            "from Hugging Face, so an internet connection is needed once.") from e
                    self._encode = model.encode
                    self._count_tokens = self._count_tokens or model.count_tokens
        return self._encode, self._count_tokens or approx_tokens

    def resume_chunks(self, sections: dict[str, str], full_text: str) -> list[str]:
        _, count = self._model_functions()
        chunks = [c for text in sections.values() if text
                  for c in split_text(text, count, settings.RESUME_CHUNK_TOKENS)]
        return chunks or split_text(full_text, count, settings.RESUME_CHUNK_TOKENS)

    def similarity(self, resume_chunks: list[str], jd_text: str) -> tuple[float, float]:
        """Return (raw cosine coverage, scaled 0..1)."""
        encode, count = self._model_functions()
        jd = jd_chunks(jd_text, count)
        if not resume_chunks or not jd:
            return 0.0, 0.0
        vectors = normalise(encode(resume_chunks + jd))
        raw = coverage(vectors[len(resume_chunks):], vectors[:len(resume_chunks)])
        return raw, scale(raw)


semantic_scorer = SemanticScorer()
