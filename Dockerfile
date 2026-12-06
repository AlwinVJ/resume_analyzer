# ==========================================
# STAGE 1: FRONTEND BUILD
# ==========================================

FROM node:22-alpine AS frontend-builder

WORKDIR /app/frontend

COPY frontend/package*.json ./

RUN npm ci

COPY frontend/ ./

ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

RUN npm run build


# ==========================================
# STAGE 2: BACKEND DEPENDENCIES
# ==========================================

FROM python:3.13-slim AS backend-builder

WORKDIR /app

# Install system dependencies if required
RUN apt-get update && apt-get install -y \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .

# Install CPU-only PyTorch first.
# This avoids installing the much larger CUDA-enabled distribution.
RUN pip install --no-cache-dir \
    --index-url https://download.pytorch.org/whl/cpu \
    torch==2.11.0

# Install remaining dependencies without reinstalling PyTorch.
RUN grep -v '^torch==' requirements.txt > requirements-docker.txt && \
    pip install --no-cache-dir -r requirements-docker.txt


# ==========================================
# STAGE 3: FINAL PRODUCTION IMAGE
# ==========================================

FROM python:3.13-slim

WORKDIR /app

# Install Nginx and process manager
RUN apt-get update && apt-get install -y \
    nginx \
    supervisor \
    && rm -rf /var/lib/apt/lists/*

# Copy installed Python packages
COPY --from=backend-builder /usr/local/lib/python3.13/site-packages \
    /usr/local/lib/python3.13/site-packages

COPY --from=backend-builder /usr/local/bin \
    /usr/local/bin

# Copy backend source code
COPY api/ ./api/
COPY configs/ ./configs/
COPY src/ ./src/
COPY scripts/ ./scripts/
COPY data/ ./data/

# Copy frontend production build
COPY --from=frontend-builder \
    /app/frontend/dist \
    /usr/share/nginx/html

# Nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf
RUN rm -f /etc/nginx/sites-enabled/default

# Supervisor configuration
COPY supervisord.conf /etc/supervisor/conf.d/supervisord.conf

# Persistent storage defaults for Docker / Render Persistent Disk (/var/data)
ENV DATA_DIR=/var/data \
    HF_HOME=/var/data/cache/huggingface

# Create fallback persistent mount root (Render mounts the persistent disk here at runtime)
RUN mkdir -p /var/data

EXPOSE 10000

CMD ["sh", "-c", "sed -i \"s/listen [0-9]\\+;/listen ${PORT:-10000};/\" /etc/nginx/conf.d/default.conf && exec /usr/bin/supervisord -n"]