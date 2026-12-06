"""The embedding model, loaded once per process and shared by /analyze and /screen."""
import os
import threading

import numpy as np

from configs.settings import MODEL_NAME, settings
from src.utils.logger import logger


class EmbeddingModel:
    def __init__(self):
        settings.HF_CACHE_DIR.mkdir(parents=True, exist_ok=True)
        os.environ.setdefault("HF_HOME", str(settings.HF_CACHE_DIR))
        from sentence_transformers import SentenceTransformer
        logger.info("Loading embedding model %s", MODEL_NAME)
        self.model = SentenceTransformer(MODEL_NAME, cache_folder=str(settings.HF_CACHE_DIR))
        self.max_tokens = int(getattr(self.model, "max_seq_length", 256) or 256)

    def encode(self, texts):
        embeddings = self.model.encode(list(texts), normalize_embeddings=True, show_progress_bar=False)
        return np.asarray(embeddings, dtype="float32")

    def count_tokens(self, text: str) -> int:
        return len(self.model.tokenizer.tokenize(text or ""))


_shared = None
_lock = threading.Lock()


def get_embedding_model():
    """Load the model on first use and return the same instance afterwards."""
    global _shared
    if _shared is None:
        with _lock:
            if _shared is None:
                _shared = EmbeddingModel()
    return _shared


def set_embedding_model(model) -> None:
    """Tests and evaluation scripts can install their own model (anything with encode/count_tokens)."""
    global _shared
    with _lock:
        _shared = model
