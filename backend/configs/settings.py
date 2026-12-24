import json
import os
from pathlib import Path

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def _parse_origin_list(value) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        raw = value.strip()
        if not raw:
            return []
        if raw.startswith("["):
            parsed = json.loads(raw)
            if not isinstance(parsed, list):
                raise ValueError("Origin list JSON must be an array of origin strings.")
            items = [str(item) for item in parsed]
        else:
            items = raw.split(",")
    elif isinstance(value, (list, tuple, set)):
        items = [str(item) for item in value]
    else:
        raise ValueError("Origins must be a comma-separated string or list of strings.")

    origins: list[str] = []
    for item in items:
        origin = item.strip().rstrip("/")
        if not origin:
            continue
        if "*" in origin:
            raise ValueError(f"Wildcard origin '{origin}' is not allowed in FRONTEND_ORIGINS.")
        if not (origin.startswith("http://") or origin.startswith("https://")):
            raise ValueError(f"Invalid origin '{origin}': must start with http:// or https://.")
        if origin not in origins:
            origins.append(origin)
    return origins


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

    # --- Environment & centralized persistent storage ---
    ENVIRONMENT: str = "development"
    STORAGE_BACKEND: str = "local"  # 'local' (dev) | 's3' (S3-compatible external storage for Render Free)
    ALLOW_EPHEMERAL_STORAGE: bool = False  # explicit opt-in only for stateless demos without S3
    STORAGE_DIR: Path = PROJECT_ROOT / "storage"  # local storage root or temp/model-cache dir on Render Free
    RESUME_LIBRARY_DIR: Path | None = None  # optional override for local STORAGE_BACKEND
    REQUIRE_PERSISTENT_STORAGE: bool = False

    # --- S3-compatible external object storage (used when STORAGE_BACKEND=s3) ---
    S3_BUCKET: str | None = None
    S3_ENDPOINT_URL: str | None = None
    S3_REGION: str = "auto"
    S3_ACCESS_KEY_ID: SecretStr | None = None
    S3_SECRET_ACCESS_KEY: SecretStr | None = None
    S3_PREFIX: str = "resume-analyzer"
    S3_FORCE_PATH_STYLE: bool = True

    # --- LLM providers ---
    # The key is a SecretStr so it never shows up when settings are printed or logged.
    GROQ_API_KEY: SecretStr | None = None
    # llama-3.3-70b-versatile was shut down on the free tier on 2026-08-16; Groq recommends gpt-oss-120b.
    GROQ_MODEL: str = "openai/gpt-oss-120b"
    GROQ_BASE_URL: str = "https://api.groq.com/openai/v1"
    GEMINI_API_KEY: SecretStr | None = None
    GEMINI_JD_MODEL: str = "gemini-3.1-flash-lite"
    GEMINI_RESUME_SKILLS_MODEL: str = "gemini-3.1-flash-lite"
    GEMINI_UNMATCHED_SKILL_MODEL: str = "gemini-3.5-flash-lite"
    GEMINI_CANDIDATE_PROFILE_MODEL: str = "gemini-3.5-flash-lite"
    LLM_TEMPERATURE: float = 0.1
    LLM_TIMEOUT_S: int = 60
    ANALYSIS_LLM_BUDGET_S: float = 80  # shared across all Gemini stages of one /analyze request
    LLM_MAX_TOKENS: int = 4096        # cap on the reply length incl. reasoning (Groq: max_completion_tokens)
    LLM_REASONING_EFFORT: str = "low" # gpt-oss models only: low | medium | high
    LLM_MAX_RETRIES: int = 4          # extra attempts after transient provider failures
    LLM_MAX_RETRY_WAIT_S: float = 30  # fail fast when the provider asks for a longer wait
    LLM_MAX_PACE_WAIT_S: float = 60   # max wait for the tokens-per-minute budget before sending

    # --- API ---
    FRONTEND_ORIGINS: list[str] | str = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    CORS_ORIGINS: list[str] | str | None = None  # deprecated alias; prefer FRONTEND_ORIGINS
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
    # --- Candidate Pool & Resource Guards (Render Free 512 MB RAM ceiling) ---
    SCREEN_SEMANTIC_WEIGHT: float = 0.6        # relevance = semantic coverage x 0.6 + skill coverage x 0.4
    SCREEN_SKILL_WEIGHT: float = 0.4
    SCREEN_MAX_TOP_N: int = 100
    MAX_POOL_RESUMES: int = 100
    MAX_CONCURRENT_INFERENCE: int = 1
    INFERENCE_ACQUIRE_TIMEOUT_S: float = 30.0
    WARM_UP_ON_START: bool = False             # lazy load by default to fit Render Free 512 MB RAM ceiling

    # Chunk sizes in tokens (the embedding model reads at most 256).
    RESUME_CHUNK_TOKENS: int = 200
    JD_CHUNK_TOKENS: int = 120
    SEMANTIC_SIM_FLOOR: float = 0.25
    SEMANTIC_SIM_CEILING: float = 0.75

    @field_validator("STORAGE_BACKEND", mode="before")
    @classmethod
    def _validate_storage_backend(cls, value):
        backend = str(value or "local").strip().lower()
        if backend not in ("local", "s3"):
            raise ValueError(f"Invalid STORAGE_BACKEND '{backend}': must be 'local' or 's3'.")
        return backend

    @field_validator("STORAGE_DIR", mode="before")
    @classmethod
    def _resolve_storage_dir(cls, value):
        raw = value
        if raw is None or (isinstance(raw, str) and not raw.strip()):
            raw = os.getenv("DATA_DIR", "").strip() or None
        if raw is None:
            return PROJECT_ROOT / "storage"
        path = Path(str(raw)).expanduser()
        return path if path.is_absolute() else (PROJECT_ROOT / path).resolve()

    @field_validator("RESUME_LIBRARY_DIR", mode="before")
    @classmethod
    def _resolve_optional_dir(cls, value):
        if value is None or (isinstance(value, str) and not value.strip()):
            return None
        path = Path(str(value)).expanduser()
        return path if path.is_absolute() else (PROJECT_ROOT / path).resolve()

    @field_validator("FRONTEND_ORIGINS", mode="before")
    @classmethod
    def _validate_frontend_origins(cls, value):
        return _parse_origin_list(value)

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def _validate_cors_origins(cls, value):
        if value is None:
            return None
        return _parse_origin_list(value)

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.strip().lower() == "production" or os.getenv("RENDER", "").strip().lower() == "true"

    @property
    def allowed_origins(self) -> list[str]:
        if self.CORS_ORIGINS:
            merged = list(self.FRONTEND_ORIGINS) if isinstance(self.FRONTEND_ORIGINS, list) else []
            for origin in self.CORS_ORIGINS:
                if origin not in merged:
                    merged.append(origin)
            return merged
        return list(self.FRONTEND_ORIGINS) if isinstance(self.FRONTEND_ORIGINS, list) else []

    @property
    def DATA_DIR(self) -> Path:
        return self.STORAGE_DIR

    @property
    def effective_storage_dir(self) -> Path:
        return self.STORAGE_DIR

    @property
    def RESUMES_DIR(self) -> Path:
        return self.RESUME_LIBRARY_DIR or (self.STORAGE_DIR / "resumes")

    @property
    def UPLOADS_DIR(self) -> Path:
        return self.RESUMES_DIR

    @property
    def INDEXES_DIR(self) -> Path:
        return self.STORAGE_DIR / "indexes"

    @property
    def METADATA_DIR(self) -> Path:
        return self.STORAGE_DIR / "metadata"

    @property
    def CACHE_DIR(self) -> Path:
        return self.STORAGE_DIR / "cache"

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

    def _local_dirs(self) -> tuple[Path, ...]:
        if self.STORAGE_BACKEND == "s3":
            return (self.STORAGE_DIR, self.CACHE_DIR, self.HF_CACHE_DIR)
        return (
            self.STORAGE_DIR,
            self.RESUMES_DIR,
            self.INDEXES_DIR,
            self.METADATA_DIR,
            self.CACHE_DIR,
            self.HF_CACHE_DIR,
        )

    def is_storage_ready(self) -> bool:
        if not all(d.is_dir() for d in self._local_dirs()):
            return False
        probe = self.STORAGE_DIR / ".storage_readiness_check"
        try:
            probe.write_text("ok", encoding="utf-8")
            probe.unlink(missing_ok=True)
        except OSError:
            return False
        if self.STORAGE_BACKEND == "s3":
            try:
                from src.storage.provider import create_storage_provider
                return create_storage_provider(self).health_check()
            except Exception:
                return False
        return True

    def ensure_storage_dirs(self) -> None:
        """Validate persistence configuration, initialize local scratch/cache dirs, and verify external storage."""
        if (self.is_production or self.REQUIRE_PERSISTENT_STORAGE) and self.STORAGE_BACKEND == "local":
            if not self.ALLOW_EPHEMERAL_STORAGE:
                raise RuntimeError(
                    "Production requires STORAGE_BACKEND='s3' with S3_BUCKET and credentials because Render Free "
                    "filesystems are ephemeral (or set ALLOW_EPHEMERAL_STORAGE=true explicitly for non-persistent mode)."
                )
            if not (os.getenv("STORAGE_DIR", "").strip() or os.getenv("DATA_DIR", "").strip()):
                raise RuntimeError(
                    "STORAGE_DIR must be explicitly set when using local storage in production."
                )

        for directory in self._local_dirs():
            try:
                directory.mkdir(parents=True, exist_ok=True)
            except OSError as exc:
                raise RuntimeError(f"Failed to initialize storage directory '{directory}': {exc}") from exc

        probe = self.STORAGE_DIR / ".storage_write_check"
        try:
            probe.write_text("ok", encoding="utf-8")
            probe.unlink(missing_ok=True)
        except OSError as exc:
            raise RuntimeError(f"Storage directory '{self.STORAGE_DIR}' is not writable: {exc}") from exc

        if self.STORAGE_BACKEND == "s3":
            from src.storage.provider import create_storage_provider
            provider = create_storage_provider(self)
            if not provider.health_check():
                raise RuntimeError(
                    f"External S3 storage bucket '{self.S3_BUCKET}' could not be reached or accessed."
                )

        os.environ.setdefault("HF_HOME", str(self.HF_CACHE_DIR))


settings = Settings()

# Backward-compatible names still imported by src/rag/*. Remove once those modules use `settings`.
MODEL_NAME = settings.EMBEDDING_MODEL
TOP_K = settings.TOP_K
SIMILARITY_THRESHOLD = settings.SIMILARITY_THRESHOLD
SEMANTIC_WEIGHT = settings.SEMANTIC_WEIGHT
BM25_WEIGHT = settings.BM25_WEIGHT
