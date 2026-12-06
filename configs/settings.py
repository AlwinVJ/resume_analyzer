import os
from pathlib import Path

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=PROJECT_ROOT / ".env", env_file_encoding="utf-8", extra="ignore"
    )

    # --- Embeddings / retrieval ---
    EMBEDDING_MODEL: str = "all-MiniLM-L6-v2"
    TOP_K: int = 3
    SIMILARITY_THRESHOLD: float = 0.30
    SEMANTIC_WEIGHT: float = 0.7
    BM25_WEIGHT: float = 0.3

    # --- Paths (centralized persistent storage; defaults to ./storage locally, /var/data in Docker/Render) ---
    DATA_DIR: Path = PROJECT_ROOT / "storage"
    STORAGE_DIR: Path | None = None
    RESUME_LIBRARY_DIR: Path | None = None  # optional override; defaults to DATA_DIR/uploads

    # --- LLM (Groq, OpenAI-compatible API) ---
    # The key is a SecretStr so it never shows up when settings are printed or logged.
    GROQ_API_KEY: SecretStr | None = None
    # llama-3.3-70b-versatile was shut down on the free tier on 2026-08-16; Groq recommends gpt-oss-120b.
    GROQ_MODEL: str = "openai/gpt-oss-120b"
    GROQ_BASE_URL: str = "https://api.groq.com/openai/v1"
    LLM_TEMPERATURE: float = 0.1
    LLM_TIMEOUT_S: int = 60
    LLM_MAX_TOKENS: int = 4096        # cap on the reply length incl. reasoning (Groq: max_completion_tokens)
    LLM_REASONING_EFFORT: str = "low" # gpt-oss models only: low | medium | high
    LLM_MAX_RETRIES: int = 4          # extra attempts after a 429 / 5xx / network error
    LLM_MAX_RETRY_WAIT_S: float = 30  # if Groq asks us to wait longer than this, fail fast
    LLM_MAX_PACE_WAIT_S: float = 60   # max wait for the tokens-per-minute budget before sending

    # --- API ---
    CORS_ORIGINS: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]
    MAX_UPLOAD_MB: int = 10
    MAX_PAGES: int = 10
    MIN_JD_CHARS: int = 50
    MAX_JD_CHARS: int = 20_000

    # --- /analyze ---
    MIN_RESUME_CHARS: int = 200            # less text than this = probably a scanned (image) PDF
    MAX_RESUME_CHARS_FOR_LLM: int = 15_000 # longer resumes are cut before being sent to the LLM
    JD_CACHE_SIZE: int = 64                # parsed job descriptions kept in memory (bulk = 1 parse)
    DEFAULT_JOB_LEVEL: str = "mid"         # used when the JD gives no level or years
    # Raw cosine similarity from all-MiniLM-L6-v2 is mapped linearly onto 0..1 between these
    # two values. Tune with: python -m scripts.check_semantic_calibration
    # Measured on the sample resumes (2026-11-21): unrelated JD 0.17-0.27, other-domain tech JD
    # 0.30-0.53, matching JD 0.61-0.74.
    # --- Candidate Pool ---
    SCREEN_SEMANTIC_WEIGHT: float = 0.6        # relevance = semantic coverage x 0.6 + skill coverage x 0.4
    SCREEN_SKILL_WEIGHT: float = 0.4
    SCREEN_MAX_TOP_N: int = 100
    WARM_UP_ON_START: bool = True               # load the model and index the pool at startup

    # Chunk sizes in tokens (the embedding model reads at most 256).
    RESUME_CHUNK_TOKENS: int = 200
    JD_CHUNK_TOKENS: int = 120
    SEMANTIC_SIM_FLOOR: float = 0.25
    SEMANTIC_SIM_CEILING: float = 0.75

    @field_validator("DATA_DIR", mode="before")
    @classmethod
    def _resolve_data_dir(cls, value):
        if value is None or (isinstance(value, str) and not value.strip()):
            return PROJECT_ROOT / "storage"
        path = Path(value).expanduser()
        return path if path.is_absolute() else (PROJECT_ROOT / path).resolve()

    @field_validator("STORAGE_DIR", "RESUME_LIBRARY_DIR", mode="before")
    @classmethod
    def _resolve_optional_dir(cls, value):
        if value is None or (isinstance(value, str) and not value.strip()):
            return None
        path = Path(value).expanduser()
        return path if path.is_absolute() else (PROJECT_ROOT / path).resolve()

    @property
    def effective_storage_dir(self) -> Path:
        return self.STORAGE_DIR or self.DATA_DIR

    @property
    def UPLOADS_DIR(self) -> Path:
        return self.RESUME_LIBRARY_DIR or (self.DATA_DIR / "uploads")

    @property
    def INDEXES_DIR(self) -> Path:
        return (self.STORAGE_DIR / "indexes") if self.STORAGE_DIR else (self.DATA_DIR / "indexes")

    @property
    def METADATA_DIR(self) -> Path:
        return (self.STORAGE_DIR / "metadata") if self.STORAGE_DIR else (self.DATA_DIR / "metadata")

    @property
    def CACHE_DIR(self) -> Path:
        return self.DATA_DIR / "cache"

    @property
    def HF_CACHE_DIR(self) -> Path:
        hf_home = os.getenv("HF_HOME", "").strip()
        if hf_home:
            return Path(hf_home).expanduser()
        return self.CACHE_DIR / "huggingface"

    @property
    def INDEX_PATH(self) -> Path:
        return self.INDEXES_DIR / "faiss_index.bin"

    @property
    def METADATA_PATH(self) -> Path:
        return self.METADATA_DIR / "library.json"

    @property
    def EMBEDDINGS_PATH(self) -> Path:
        return self.INDEXES_DIR / "embeddings.npz"

    def ensure_storage_dirs(self) -> None:
        """Create required persistent storage directories and verify write access."""
        required_dirs = (
            self.DATA_DIR,
            self.UPLOADS_DIR,
            self.INDEXES_DIR,
            self.METADATA_DIR,
            self.CACHE_DIR,
            self.HF_CACHE_DIR,
        )
        for directory in required_dirs:
            try:
                directory.mkdir(parents=True, exist_ok=True)
            except OSError as exc:
                raise RuntimeError(f"Failed to initialize storage directory '{directory}': {exc}") from exc

        probe = self.DATA_DIR / ".storage_write_check"
        try:
            probe.write_text("ok", encoding="utf-8")
            probe.unlink(missing_ok=True)
        except OSError as exc:
            raise RuntimeError(f"Storage directory '{self.DATA_DIR}' is not writable: {exc}") from exc

        os.environ.setdefault("HF_HOME", str(self.HF_CACHE_DIR))


settings = Settings()

# Backward-compatible names still imported by src/rag/*. Remove once those modules use `settings`.
MODEL_NAME = settings.EMBEDDING_MODEL
TOP_K = settings.TOP_K
SIMILARITY_THRESHOLD = settings.SIMILARITY_THRESHOLD
SEMANTIC_WEIGHT = settings.SEMANTIC_WEIGHT
BM25_WEIGHT = settings.BM25_WEIGHT