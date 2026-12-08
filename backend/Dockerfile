# ==========================================
# STAGE 1: PYTHON DEPENDENCIES BUILDER
# ==========================================
FROM python:3.13-slim AS builder

WORKDIR /build

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .

# Install CPU-only PyTorch first to avoid pulling large CUDA packages
RUN pip install --no-cache-dir \
    --index-url https://download.pytorch.org/whl/cpu \
    torch==2.11.0

# Install runtime dependencies (skipping torch and dev-only test runner pytest)
RUN grep -Ev '^(torch|pytest)==' requirements.txt > requirements-prod.txt && \
    pip install --no-cache-dir -r requirements-prod.txt

# ==========================================
# STAGE 2: PRODUCTION RUNTIME IMAGE
# ==========================================
FROM python:3.13-slim

WORKDIR /app

# Create non-root runtime user and ephemeral scratch/cache directory
RUN groupadd --gid 10001 appuser && \
    useradd --uid 10001 --gid 10001 --create-home --shell /usr/sbin/nologin appuser && \
    mkdir -p /tmp/resume_analyzer/cache/huggingface /app && \
    chown -R appuser:appuser /app /tmp/resume_analyzer

COPY --from=builder /usr/local/lib/python3.13/site-packages /usr/local/lib/python3.13/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin

COPY --chown=appuser:appuser api/ ./api/
COPY --chown=appuser:appuser configs/ ./configs/
COPY --chown=appuser:appuser src/ ./src/

# Memory-capped runtime defaults for Render Free (512 MB RAM, ephemeral FS + S3 persistence)
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    ENVIRONMENT=production \
    STORAGE_BACKEND=s3 \
    STORAGE_DIR=/tmp/resume_analyzer \
    HF_HOME=/tmp/resume_analyzer/cache/huggingface \
    WARM_UP_ON_START=false \
    OMP_NUM_THREADS=1 \
    OPENBLAS_NUM_THREADS=1 \
    MKL_NUM_THREADS=1 \
    NUMEXPR_NUM_THREADS=1 \
    TOKENIZERS_PARALLELISM=false \
    MALLOC_ARENA_MAX=2 \
    PORT=8000

USER appuser

EXPOSE 8000

CMD ["sh", "-c", "exec uvicorn api.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers"]
