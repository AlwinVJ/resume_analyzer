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

# Create non-root runtime user and persistent storage mount directory
RUN groupadd --gid 10001 appuser && \
    useradd --uid 10001 --gid 10001 --create-home --shell /usr/sbin/nologin appuser && \
    mkdir -p /var/data /app && \
    chown -R appuser:appuser /app /var/data

COPY --from=builder /usr/local/lib/python3.13/site-packages /usr/local/lib/python3.13/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin

COPY --chown=appuser:appuser api/ ./api/
COPY --chown=appuser:appuser configs/ ./configs/
COPY --chown=appuser:appuser src/ ./src/

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    ENVIRONMENT=production \
    STORAGE_DIR=/var/data \
    HF_HOME=/var/data/cache/huggingface \
    PORT=8000

USER appuser

EXPOSE 8000

CMD ["sh", "-c", "exec uvicorn api.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers"]
