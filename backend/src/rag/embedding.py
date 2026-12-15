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
        os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

        import torch

        try:
            torch.set_num_threads(1)
            torch.set_num_interop_threads(1)
        except RuntimeError:
            pass
        self._torch = torch

        from sentence_transformers import SentenceTransformer

        logger.info("Loading embedding model %s", MODEL_NAME)
        try:
            self.model = SentenceTransformer(
                MODEL_NAME,
                cache_folder=str(settings.HF_CACHE_DIR),
                local_files_only=True,
            )
        except Exception:
            self.model = SentenceTransformer(
                MODEL_NAME,
                cache_folder=str(settings.HF_CACHE_DIR),
            )
        self.max_tokens = int(getattr(self.model, "max_seq_length", 256) or 256)

    def encode(self, texts):
        items = list(texts)
        if not items:
            return np.zeros((0, 384), dtype="float32")
        with self._torch.inference_mode():
            embeddings = self.model.encode(
                items,
                batch_size=16,
                normalize_embeddings=True,
                show_progress_bar=False,
            )
        return np.asarray(embeddings, dtype="float32")

    def count_tokens(self, text: str) -> int:
        return len(self.model.tokenizer.tokenize(text or ""))


_shared = None
_loading = False
_load_error: str | None = None
_lock = threading.Lock()


def get_embedding_model():
    """Load the model on first use and return the same instance afterwards."""
    global _shared, _loading, _load_error
    if _shared is None:
        with _lock:
            if _shared is None:
                _loading = True
                try:
                    _shared = EmbeddingModel()
                    _load_error = None
                except Exception as exc:
                    _load_error = str(exc)
                    raise
                finally:
                    _loading = False
    return _shared


def is_embedding_model_loaded() -> bool:
    return _shared is not None


def get_model_status() -> dict:
    return {
        "loaded": _shared is not None,
        "loading": _loading,
        "error": _load_error,
        "model_name": MODEL_NAME,
        "cache_dir": str(settings.HF_CACHE_DIR),
    }


def set_embedding_model(model) -> None:
    """Tests and evaluation scripts can install their own model (anything with encode/count_tokens)."""
    global _shared, _load_error
    with _lock:
        _shared = model
        _load_error = None
