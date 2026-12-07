# Resume Analyzer

Screens resumes against a job description. Resume PDFs are parsed into sections, embedded with Sentence-Transformers, indexed in FAISS, and ranked for a job description through a FastAPI endpoint. The repository also contains three modules built for deeper, explainable analysis: an LLM job-description parser, an LLM-assisted skill-gap engine, and a weighted scoring engine.

> **Project status: prototype (branch `dev`).**
> Candidate Pool screening (`POST /screen`) ranks every resume in the pool by semantic coverage and skill coverage.
> Detailed analysis (`POST /analyze`) uses the LLM JD parser, the skill engine and the scoring engine.
> See [Implementation status](#implementation-status) and [Known limitations](#known-limitations) before relying on any scores.

---

## Contents

- [How it works](#how-it-works)
- [Implementation status](#implementation-status)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Running the screening API](#running-the-screening-api)
- [Using the standalone modules](#using-the-standalone-modules)
- [Configuration](#configuration)
- [Persistent Storage and Render Deployment](#persistent-storage-and-render-deployment)
- [Testing](#testing)
- [Known limitations](#known-limitations)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [Team](#team)
- [License](#license)

---

## How it works

Two paths share the same embedding model and chunker.

```
CANDIDATE POOL (indexed automatically)
  data/resumes/*.pdf  (or POST /resumes)
    → extract_pdf_text()                 text, with clear errors for scanned / corrupt files
    → ResumeParser.parse()               sections by header
    → split_text()                       chunks of ≤ 200 tokens (the model reads 256), 1-line overlap
    → EmbeddingModel.encode()            all-MiniLM-L6-v2, 384-d, normalised
    → ResumeLibrary                      storage/library/library.json + embeddings.npz (no pickle)
  Before every screen, new / changed / deleted PDFs are detected (size, mtime, SHA-256) and only
  those are re-embedded.

POST /screen {job_description, top_n}
    → JD skills from the Groq JD parse (cached; falls back to the JD's own keywords)
    → every resume scored:  semantic coverage (each JD chunk vs its best resume chunk)
                            skill coverage    (required skills weigh more than preferred)
    → relevance 0–100 = 60% semantic + 40% skills, ranked; top_n candidates returned
    → two evidence snippets per candidate from hybrid retrieval (dense + BM25+, rank fusion)

POST /analyze {file | resume_id, job_description}  → full MatchResult (see below)
```

`/analyze` is built from these modules:

```
JobDescriptionParserLLM.parse(jd)     → structured JD (title, experience, required/preferred skills, education)
SkillPipeline.run(sections, jd)       → matched, missing and uncertain skills with evidence and overlap ratio
score_resume(resume_data, jd_data)    → final score (0–100), verdict, per-feature breakdown, insights
```

---

## Implementation status

| Component | Location | Status |
|---|---|---|
| PDF text extraction | `src/parsers/pdf_parser.py` | ✅ Works for text-based PDFs |
| Resume section parsing | `src/parsers/resume_parser.py` | 🟡 Recognises a fixed list of headers; contact details are not extracted |
| Batch resume loading | `src/parsers/resume_loader.py` | ✅ Loads every `*.pdf` in a folder |
| Embedding model (loaded once) and chunking | `src/rag/embedding.py`, `src/rag/chunking.py` | ✅ |
| Candidate pool with automatic indexing | `src/library/store.py` | ✅ `GET/POST/DELETE /resumes` |
| Candidate Pool screening | `src/screening/` | ✅ `POST /screen` (relevance, not a match score) |
| Hybrid retrieval (dense + BM25+, rank fusion) | `src/rag/hybrid_retriever.py` | ✅ Evidence snippets in `/screen` |
| Retrieval evaluation set | `eval/`, `scripts/evaluate_retrieval.py` | ✅ 30 resumes × 10 JDs, graded |
| LLM JD parser | `src/parsers/job_description_parser_llm.py` | ✅ Integrated in `POST /analyze` (needs Groq key) |
| Skill engine | `src/skill_engine/` | ✅ Integrated in `POST /analyze` (needs Groq key) |
| Scoring engine | `src/scoring/` | ✅ Integrated in `POST /analyze` |
| BM25 / hybrid retrieval, rerankers, query expansion, RAG pipeline | `src/rag/` | 🔌 Implemented; not used by the API |
| Resume upload, 1:1 analysis endpoint, database | — | ✅ Implemented |

✅ working · 🟡 partial · 🔌 implemented but not integrated · ❌ missing

---

## Tech stack

| Area | Technology |
|---|---|
| Language | Python 3.13 (version used by the team) |
| API | FastAPI 0.136, Uvicorn 0.48, Pydantic 2 |
| PDF parsing | PyMuPDF 1.27 |
| Embeddings | sentence-transformers 5.4 with `all-MiniLM-L6-v2` |
| Vector search | faiss-cpu 1.13 (`IndexFlatL2`) |
| Keyword search | rank-bm25 0.2 |
| Reranking | Cross-encoder `cross-encoder/ms-marco-MiniLM-L-6-v2` |
| LLM | [Groq](https://console.groq.com) API, `openai/gpt-oss-120b` by default (JD parser and skill engine) |

---

## Project structure

```
resume_analyzer/
├── frontend/                        React + TypeScript + Vite SPA (deployed on Vercel)
│   ├── src/
│   │   ├── components/              UI components
│   │   ├── context/                 App navigation & state
│   │   ├── services/api/            Centralized API client (VITE_API_BASE_URL)
│   │   ├── types/
│   │   ├── utils/
│   │   └── views/                   Dashboard, Analyze, Bulk Screening, History
│   ├── Dockerfile                   Multi-stage Node + Nginx container (local testing)
│   ├── nginx.conf                   SPA routing config for containerized testing
│   ├── vercel.json                  Vercel SPA rewrite rule
│   ├── .env.example                 Public VITE_API_BASE_URL example
│   ├── package.json
│   └── vite.config.ts
├── backend/                         FastAPI + Uvicorn service (deployed via Docker on Render)
│   ├── api/
│   │   ├── main.py                  FastAPI app: /health, /ready, /screen, /resumes, /analyze
│   │   ├── errors.py                Consistent JSON error formatting
│   │   └── schemas.py               Request/response models
│   ├── configs/
│   │   └── settings.py              Centralized Pydantic settings (STORAGE_DIR, CORS, HF_HOME)
│   ├── data/
│   │   ├── resumes/                 Sample synthetic PDFs for local test scripts
│   │   └── job_descriptions/        Sample job description
│   ├── src/
│   │   ├── analysis/                /analyze orchestration, dates, experience, education
│   │   ├── library/                 Candidate pool store, FAISS + metadata persistence
│   │   ├── parsers/                 PDF & resume section parsing, LLM JD parser
│   │   ├── rag/                     Chunking, SentenceTransformer cache, FAISS, hybrid retrieval
│   │   ├── schemas/                 Shared Pydantic & error models
│   │   ├── scoring/                 Weighted scoring & verdict logic
│   │   ├── screening/               Candidate pool relevance ranking
│   │   ├── skill_engine/            Skill extraction, normalization & gap report
│   │   └── utils/                   Shared logger
│   ├── scripts/                     Standalone evaluation & check scripts
│   ├── tests/                       Automated pytest suite
│   ├── Dockerfile                   Multi-stage Python 3.13-slim CPU-only PyTorch + Uvicorn
│   ├── .dockerignore
│   ├── .env.example
│   ├── pytest.ini
│   └── requirements.txt
└── README.md
```

---

## Getting started

### Prerequisites

- **Python 3.13** and **Node.js 22+**
- **Git**
- **Internet access on first run** (to download `all-MiniLM-L6-v2` from Hugging Face into `HF_HOME`)
- **A free [Groq API key](https://console.groq.com/keys)** for the LLM JD parser, `/analyze`, and AI skill extraction in `/screen`

### 1. Backend Setup (`backend/`)

```bash
git clone https://github.com/AlwinVJ/resume_analyzer.git
cd resume_analyzer
git checkout dev
python -m venv .venv
```

Activate the virtual environment and install backend dependencies:

```bash
# Windows (PowerShell)
.venv\Scripts\Activate.ps1
# macOS / Linux
source .venv/bin/activate

cd backend
pip install -r requirements.txt
```

> On Linux, install CPU-only PyTorch first to avoid pulling large CUDA wheels:
> `pip install torch==2.11.0 --index-url https://download.pytorch.org/whl/cpu`

Copy `backend/.env.example` to `backend/.env` and set `GROQ_API_KEY`:

```bash
# Windows (PowerShell)
Copy-Item .env.example .env
# macOS / Linux
cp .env.example .env
```

Start the FastAPI backend locally from `backend/`:

```bash
uvicorn api.main:app --reload --host 0.0.0.0 --port 8000
```

Interactive API docs are available at <http://127.0.0.1:8000/docs>.

### 2. Frontend Setup (`frontend/`)

In a separate terminal:

```bash
cd frontend
cp .env.example .env   # sets VITE_API_BASE_URL=http://localhost:8000
npm ci
npm run dev
```

Open <http://localhost:3000> (or <http://localhost:5173> if overriding Vite's port).

### 3. Independent Docker Containers (Local Testing)

**Backend container** (from `backend/`):

```bash
mkdir -p ./local_var_data
docker build -t resume-analyzer-backend ./backend
docker run -d --name resume-analyzer-backend -p 8000:8000 \
  --env-file ./backend/.env \
  -e ENVIRONMENT=production \
  -e FRONTEND_ORIGINS=http://localhost:8080,http://localhost:3000,http://localhost:5173 \
  -e STORAGE_DIR=/var/data \
  -e HF_HOME=/var/data/cache/huggingface \
  -v "$(pwd)/local_var_data:/var/data" \
  resume-analyzer-backend
```

**Frontend container** (from `frontend/`, serving static assets via Nginx):

```bash
docker build -t resume-analyzer-frontend \
  --build-arg VITE_API_BASE_URL=http://localhost:8000 \
  ./frontend
docker run -d --name resume-analyzer-frontend -p 8080:80 resume-analyzer-frontend
```

---

## Running the screening API

### 1. Candidate pool & automatic indexing

Upload resume PDFs through `POST /resumes` (or place PDFs in `STORAGE_DIR/resumes/`, which defaults to `backend/storage/resumes/` locally).
At startup and before every screening, `ResumeLibrary.sync()` checks size, mtime, and SHA-256 and only re-embeds new or modified PDFs. Metadata (`library.json`), embeddings (`embeddings.npz`), and the FAISS index (`faiss_index.bin`) are persisted under `STORAGE_DIR`. To force a full rebuild: `POST /resumes/reindex` or `python -m scripts.check_indexing_service` from `backend/`.

### 2. Start the server

```bash
cd backend
uvicorn api.main:app --reload
```

Interactive API docs are at <http://127.0.0.1:8000/docs>.

### 4. Screen candidates

```bash
curl -X POST http://127.0.0.1:8000/screen \
  -H "Content-Type: application/json" \
  -d '{"job_description": "Frontend Engineer with React, TypeScript and Next.js. Jest and Cypress testing. 3+ years.", "top_n": 5}'
```

```json
{
  "job_title": "Frontend Engineer",
  "total_candidates": 6, "returned": 5,
  "skill_source": "ai",
  "jd_skills": ["react", "typescript", "next.js", "jest", "cypress"],
  "warnings": [],
  "candidates": [
    { "rank": 1, "resume_id": "3f9a…", "file_name": "Jordan_Lee_Frontend_Resume.pdf", "candidate_name": "Jordan Lee",
      "relevance": 93, "score": 93, "score_type": "relevance",
      "semantic_similarity": 0.94, "skill_coverage": 0.92,
      "matched_skills": ["react", "typescript", "jest"], "missing_skills": ["cypress"], "missing_required_skills": ["cypress"],
      "evidence": [{ "section": "technical_skills", "text": "Languages: JavaScript (ES6+), TypeScript…", "matched_terms": ["typescript"] }] }
  ]
}
```

| Field | Meaning |
|---|---|
| `rank` | Position decided by the backend; display candidates in this order |
| `relevance` | Pre-screen value 0–100: 60% semantic coverage + 40% skill coverage. It is **not** the `/analyze` match score and has no verdict. `score` repeats it for older clients |
| `skill_source` | `ai` (skills from the Groq JD parse, 1 cached call per new JD) or `keywords` (fallback when Groq is unavailable) |
| `total_candidates` | Every readable resume in the pool is ranked; `top_n` (1–100, default 10) only limits how many are returned |

For the full match score and verdict of one candidate, call `/analyze` with its `resume_id`.

### Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/` | Root API status message |
| `GET` | `/health` | Lightweight liveness probe (never loads models) |
| `GET` | `/ready` | Readiness probe reporting storage writability and model initialization state |
| `POST` | `/screen` | Rank every resume in the pool for a job description |
| `GET` | `/resumes` | List the pool (including files that could not be read, with the reason) |
| `GET` | `/resumes/{resume_id}` | One pool resume with its section text |
| `POST` | `/resumes` | Add a PDF to the pool (`multipart` field `file`); indexed immediately; duplicates detected |
| `DELETE` | `/resumes/{resume_id}` | Remove a resume from the pool (deletes the file) |
| `POST` | `/resumes/reindex` | Force a full re-index (normally not needed) |
| `POST` | `/analyze` | Detailed analysis: upload a PDF (`multipart`), or JSON `{"resume_id", "job_description"}` for a pool resume (needs a Groq key) |

### Analyse one resume: `POST /analyze`

`multipart/form-data` with `file` (PDF, max 10 MB and 10 pages) and `job_description` (50 to 20,000 characters):

```bash
curl -X POST http://127.0.0.1:8000/analyze \
  -F "file=@data/resumes/Alex_Mercer_ML_Backend_Resume.pdf" \
  -F "job_description=$(cat data/job_descriptions/sample_jd.txt)"
```

It returns a `MatchResult` (`src/schemas/match.py`): a 0–100 score and verdict (80+ Strong, 65+ Moderate),
points per feature with their maxima, the skill gap, experience (total, relevant and internship months,
with High/Medium/Low compatibility) and education (qualifications, with Exceeds/Meets/Partially meets/Does
not meet), evidence quotes and recommendations. How it works is described in `src/analysis/__init__.py`:

- Groq calls per resume: 2–3 (skill engine plus one profile extraction, run in parallel). The job description
  is parsed once and cached, so a bulk run with one JD does not re-parse it.
- The LLM only copies facts (roles, dates, degrees) and judges relevance. Python checks every fact against
  the resume text, does all date arithmetic, and drops anything it cannot find.
- Errors are JSON `{"detail": "...", "error_code": "..."}`: `UNSUPPORTED_FILE` 415, `FILE_TOO_LARGE` 413,
  `SCANNED_PDF` / `CORRUPT_PDF` / `INVALID_INPUT` 422, `LLM_UNAVAILABLE` 503 (with `Retry-After` on rate limits).

---

## Using the standalone modules

These modules are not called by the API yet. You can use them directly from Python.

### Parse a resume

```python
from src.parsers.pdf_parser import PDFParser
from src.parsers.resume_parser import ResumeParser

text = PDFParser.extract_text("data/resumes/Alex_Mercer_ML_Backend_Resume.pdf")
sections = ResumeParser.parse(text)
# {'professional_summary': '...', 'technical_skills': '...', 'experience': '...', 'education': '...'}
```

A header is recognised only when the whole line exactly matches one of the following (case-insensitive): `Professional Summary`, `Summary`, `Education`, `Technical Skills`, `Skills`, `Core Competencies`, `Projects`, `Experience`, `Work Experience`, `Professional Experience`, `Certifications`.

### Parse a job description with the LLM (requires a Groq API key)

```python
from src.parsers.job_description_parser_llm import JobDescriptionParserLLM

jd = open("data/job_descriptions/sample_jd.txt", encoding="utf-8").read()
print(JobDescriptionParserLLM.parse(jd))
```

Output schema:

```json
{
  "job_title": "string or null",
  "experience_required": { "min": "int or null", "max": "int or null" },
  "required_skills": ["lower-cased skill", "..."],
  "preferred_skills": ["..."],
  "education": ["..."]
}
```

### Skill-gap analysis (requires a Groq API key)

```python
from src.skill_engine import SkillPipeline

report = SkillPipeline().run(sections, jd)   # sections from ResumeParser, jd as text
print(report.to_dict())
```

The report contains `resume_skills`, `jd_skills`, `matched_skills`, `missing_skills` (with importance), `uncertain_skills`, `evidence_map`, `overlap_ratio` and `gap_count`. You can pass your own LLM client with `SkillPipeline(llm_client=...)`. Any object with a `generate(prompt) -> str` method works, which is how the unit tests run offline. See [`src/skill_engine/README.md`](src/skill_engine/README.md) for details.

### Weighted scoring

```python
from src.scoring.pipeline import score_resume

result = score_resume(
    resume_data={
        "relevant_experience": 2,                                   # years
        "education": [{"degree": "Bachelor's", "field": "Computer Science"}],
        "skill_overlap": 0.80,                                      # 0–1
        "semantic_similarity": 0.75,                                # 0–1
    },
    jd_data={
        "required_experience": 3,
        "required_degree": "Bachelor's",
        "required_field": "Computer Science",
    },
)
# {'final_score': 76.75, 'verdict': 'Moderate Match',
#  'insights': ['Strong skill overlap', 'Strong semantic alignment',
#               'Experience partially meets requirements', 'Education requirement satisfied'],
#  'breakdown': {'skill_overlap': 28.0, 'semantic_similarity': 18.75,
#                'experience_match': 20.0, 'education_match': 10.0}}
```

- **Verdict thresholds:** 80 or above is *Strong Match*, 65 or above is *Moderate Match*, anything lower is *Weak Match*.
- **Role weights:** `get_weights()` defines weights for `fresher`, `mid` and `senior`. `score_resume()` currently always uses `mid`.
- **Inputs:** nothing in the codebase produces these inputs automatically yet. You have to supply all of them.
- **Degree names:** `required_degree` must be one of the recognised values (`Bachelor's`, `Master's`, …). Other values, such as `B.Tech`, raise an error. See [Known limitations](#known-limitations).

---

## Configuration

| Setting | Where | Default | Used by |
|---|---|---|---|
| `MODEL_NAME` | `configs/settings.py` | `all-MiniLM-L6-v2` | Embeddings (indexing and screening) |
| `SIMILARITY_THRESHOLD` | `configs/settings.py` | `0.30` | Dense retrieval |
| `TOP_K` | `configs/settings.py` | `3` | Defined; the screening service uses its own `top_k=10` |
| `SEMANTIC_WEIGHT`, `BM25_WEIGHT` | `configs/settings.py` | `0.7`, `0.3` | Hybrid retriever |
| `GROQ_API_KEY` | `.env` | — (required for LLM features) | JD parser, skill engine |
| `GROQ_MODEL` | `.env` | `openai/gpt-oss-120b` | JD parser, skill engine |
| `GROQ_BASE_URL` | `.env` | `https://api.groq.com/openai/v1` | JD parser, skill engine |
| `LLM_TIMEOUT_S`, `LLM_MAX_TOKENS` | `.env` | `60`, `4096` | Every LLM call |
| `LLM_REASONING_EFFORT` | `.env` | `low` | gpt-oss models only |
| `LLM_MAX_RETRIES`, `LLM_MAX_RETRY_WAIT_S` | `.env` | `4`, `30` | Retries after 429 / 5xx / network errors |
| `STORAGE_DIR` | `backend/.env` | `./storage` (`/var/data` in Docker) | Root persistent data directory (`resumes/`, `indexes/`, `metadata/`, `cache/`) |
| `HF_HOME` | `backend/.env` | `STORAGE_DIR/cache/huggingface` | Hugging Face / Sentence-Transformers model cache |
| `FRONTEND_ORIGINS` | `backend/.env` | `http://localhost:5173,http://localhost:3000,...` | Comma-separated trusted CORS origins (wildcards disallowed) |
| `ENVIRONMENT` | `backend/.env` | `development` (`production` in Docker) | Enables strict production checks (requires explicit `STORAGE_DIR`) |
| `WARM_UP_ON_START` | `backend/.env` | `true` | Background-load embedding model and sync pool on startup (`false` for lazy init) |
| `PORT` | `backend/.env` | `8000` | HTTP port bound by Uvicorn (`0.0.0.0:$PORT`) |
| `RESUME_LIBRARY_DIR` | `backend/.env` | `STORAGE_DIR/resumes` | Optional override for the candidate pool PDF folder |
| `VITE_API_BASE_URL` | `frontend/.env` | `http://localhost:8000` (dev) | Public backend URL used by the Vite frontend |
| `RESUME_CHUNK_TOKENS`, `JD_CHUNK_TOKENS` | `.env` | `200`, `120` | Chunk sizes (the model reads at most 256 tokens) |
| `SCREEN_SEMANTIC_WEIGHT`, `SCREEN_SKILL_WEIGHT` | `.env` | `0.6`, `0.4` | Relevance blend in `/screen` |

If you change the embedding model or the resume chunk size, the pool is re-embedded automatically on the next start.

---

## Persistent Storage and Render Deployment

### Frontend – Vercel

Deploy the `frontend/` directory using Vercel's native GitHub + Vite integration (`frontend/Dockerfile` is only for local container testing, not Vercel deployment).

| Vercel Setting | Value |
|---|---|
| **Root Directory** | `frontend` |
| **Framework Preset** | `Vite` |
| **Build Command** | `npm run build` |
| **Output Directory** | `dist` |
| **Environment Variable: `VITE_API_BASE_URL`** | `https://<your-render-backend>.onrender.com` (no trailing slash) |

- **SPA Routing:** [`frontend/vercel.json`](frontend/vercel.json) rewrites all routes to `/index.html` so refreshing nested views does not return 404.
- **Security:** Never place `GROQ_API_KEY` or backend secrets in `VITE_*` variables; Vercel bakes all `VITE_*` values into public browser JavaScript.
- **Preview Deployments:** Vercel preview deployments generate dynamic URLs. Because wildcard CORS origins (`*` or `https://*.vercel.app`) are intentionally rejected by the backend, add specific trusted preview URLs to `FRONTEND_ORIGINS` on Render only when needed, or test previews against a dedicated staging backend.

### Backend – Render (Docker Web Service)

Create a **Web Service** on Render connected to this repository:

| Render Setting | Value |
|---|---|
| **Runtime** | `Docker` |
| **Branch** | `dev` *(or your production branch)* |
| **Dockerfile Path** | `./backend/Dockerfile` |
| **Docker Build Context Directory** | `./backend` |
| **Health Check Path** | `/health` |
| **Persistent Disk Mount Path** | `/var/data` *(requires a paid Render plan)* |
| **Environment Variable: `ENVIRONMENT`** | `production` |
| **Environment Variable: `STORAGE_DIR`** | `/var/data` |
| **Environment Variable: `HF_HOME`** | `/var/data/cache/huggingface` |
| **Environment Variable: `FRONTEND_ORIGINS`** | `https://<your-vercel-app>.vercel.app,http://localhost:5173,http://localhost:3000` |
| **Environment Variable: `GROQ_API_KEY`** | `<your-groq-api-key>` (Secret) |
| **Environment Variable: `GROQ_MODEL`** | `openai/gpt-oss-120b` |
| **Environment Variable: `WARM_UP_ON_START`** | `true` *(or `false` to defer model loading until first request)* |

Render injects `PORT` automatically at runtime; [`backend/Dockerfile`](backend/Dockerfile) runs Uvicorn directly on `0.0.0.0:${PORT:-8000}` with `--proxy-headers` and no Nginx/Supervisor overhead.

### Connecting Vercel Frontend to Render Backend

1. Deploy the **Render backend service** first and verify `GET https://<your-backend>.onrender.com/health` and `/ready`.
2. In **Vercel -> Project Settings -> Environment Variables**, set `VITE_API_BASE_URL=https://<your-backend>.onrender.com` (Production) and redeploy the frontend.
3. Copy your final Vercel URL (e.g., `https://resume-analyzer.vercel.app`) and add it to `FRONTEND_ORIGINS` in **Render -> Environment Variables** (comma-separated, no trailing slash, no `*`).
4. To add another trusted frontend origin later, append it to `FRONTEND_ORIGINS` in Render and trigger a service restart/redeploy.

### Persistent Storage Layout (`STORAGE_DIR`)

Container filesystems on Render are ephemeral across deployments and restarts. Setting `STORAGE_DIR=/var/data` with a mounted Render Persistent Disk persists all runtime artifacts:

```text
<STORAGE_DIR>/                      # /var/data on Render, backend/storage locally
├── resumes/                        # Uploaded candidate PDF resumes (POST /resumes)
├── indexes/
│   ├── embeddings.npz              # Candidate chunk embeddings (float32, no pickle)
│   └── faiss_index.bin             # Persisted FAISS vector index (IndexFlatL2)
├── metadata/
│   └── library.json                # Parsed resume metadata, sections, chunks, SHA-256 hashes
└── cache/
    └── huggingface/                # Cached all-MiniLM-L6-v2 model weights (HF_HOME)
```

- **Fail-fast in production:** When `ENVIRONMENT=production` (or `RENDER=true`), startup fails immediately if `STORAGE_DIR` is missing or not writable rather than silently falling back to ephemeral disk.
- **Note on Render Disk plans & permissions:** Render Persistent Disks are only available on paid Web Service plans and attach to a single instance (no horizontal multi-instance scaling). Note also that `backend/Dockerfile` runs as non-root `appuser` (UID `10001`); ensure the `/var/data` mount is writable by UID `10001` on the target host.

### Cold Starts, Model Caching, and Health Checks

- **Model caching:** `all-MiniLM-L6-v2` (~90 MB) is stored in `HF_HOME` (`/var/data/cache/huggingface`) and loaded once via a thread-safe singleton (`get_embedding_model()`). The unintegrated cross-encoder (`src/rag/cross_encoder_reranker.py`) is never loaded by the API, saving memory.
- **`GET /health` vs `GET /ready`:** `/health` returns `200 {"status": "healthy"}` immediately so Render health checks succeed as soon as Uvicorn binds `$PORT`. `/ready` reports storage writability and whether background warm-up / model loading has completed (`503` while initializing when `WARM_UP_ON_START=true`, or `200` with `"model_init": "lazy"` when `WARM_UP_ON_START=false`).
- **Render Free/Starter trade-offs:** Sleeping free services incur cold starts (loading PyTorch + `all-MiniLM-L6-v2`, plus ~45–60 s HF download if no persistent cache exists) and tight 512 MB RAM limits. On constrained RAM plans without a persistent disk, set `WARM_UP_ON_START=false` or upgrade instance RAM as needed.

### Backup, retention, and cleanup

- **No silent auto-deletion:** Starting a screening request or restarting the backend never deletes uploaded resumes or indexes.
- **Per-candidate removal:** `DELETE /resumes/{resume_id}` removes both the PDF under `resumes/` and its metadata/vector/FAISS entries.
- **Backups:** Use Render Disk Snapshots (or archive `/var/data/resumes`, `/var/data/metadata`, and `/var/data/indexes`). `cache/` re-downloads automatically if absent.

---

## Testing

### Unit tests (offline)

```bash
cd backend
pytest
```

The tests use a fake LLM client (`tests/mocks.py`) and a fake HTTP layer, so they need no network and no API key.

### Check scripts

The other files in `tests/` are scripts that print their results for manual inspection. They contain no assertions. Run them as modules from the repository root:

| Script | Needs | Notes |
|---|---|---|
| `python -m scripts.check_pdf_parser` | — | Extracts text from a sample PDF |
| `python -m scripts.check_resume_parser` | — | Prints parsed sections |
| `python -m scripts.check_resume_loader` | — | Parses every PDF in `data/resumes/` |
| `python -m scripts.check_llm_validation` | — | LLM output validation rules |
| `python -m scripts.check_llm_normalization` | — | LLM output normalisation |
| `python -m scripts.check_groq` | Groq key | Checks the key, one tiny call, parses a sample JD (`--skills` also runs the skill engine) |
| `python -m scripts.check_job_description_parser_llm` | Groq key | Parses a long sample JD |
| `python -m scripts.check_analyze` | Groq key, model download | Full `/analyze` logic on every PDF in `data/resumes/` (2–3 requests each) |
| `python -m scripts.check_semantic_calibration` | Model download | Raw embedding similarities, to tune `SEMANTIC_SIM_FLOOR` / `CEILING` |
| `python -m scripts.check_indexing_service` | Model download | Forces a full re-index of the pool |
| `python -m scripts.check_screening_service` | Model download | Ranks the pool for a sample JD |
| `python -m scripts.evaluate_retrieval` | Model download | Ranking quality on `eval/` (`--baseline`, `--sweep`, `--skills live\|keywords`) |
| `python -m eval.build_eval_set` | — | Regenerates the evaluation PDFs and labels from `eval/dataset_*.py` |

> ⚠️ > Run `pytest` from `backend/` to run every automated backend test. It works offline.

---

## Known limitations

These come from the backend audit of the `dev` branch. The full findings and a step-by-step plan are in [`docs/RESUME_ANALYZER_BACKEND_AUDIT.md`](docs/RESUME_ANALYZER_BACKEND_AUDIT.md).

- **Candidate Pool relevance is a pre-screen.** It ranks candidates for one job description; it is not the `/analyze` match score and carries no verdict.
- **Keyword-stuffed resumes.** A resume that lists many technologies without using them (e.g. a recruiter's) can reach the lower half of a top 5; skill coverage cannot tell "worked with" from "hired for".
- **Resume parsing.** Section headers must be on their own line; common variants (`Skills:`, `Work History`, `Internships`) are recognised. Scanned and corrupt PDFs get a clear error and are listed, not ranked.
- **Semantic score calibration.** The 0–1 semantic feature maps raw cosine similarity between `SEMANTIC_SIM_FLOOR` and `SEMANTIC_SIM_CEILING`. The defaults are estimates; tune them with `scripts.check_semantic_calibration`.
- **Groq free-tier limits.** Limits apply per organisation and model (requests and tokens per minute and per day). The client retries short waits, then fails with a clear 503 error. Check your limits at https://console.groq.com/settings/limits.
- **No authentication or database.** `/analyze` uploads are not stored; `POST /resumes` saves PDFs into `data/resumes/`.
- **Ranking quality is measured on synthetic data.** On `eval/` (30 synthetic resumes, 10 JDs) the new ranking scores Recall@5 1.00, nDCG@10 0.97 (old pipeline: 0.60 and 0.54). Synthetic resumes are cleaner than real ones, so expect lower numbers on real pools; add real, anonymised resumes to `eval/` to measure them.

---

## Roadmap

The audit's implementation roadmap has eight phases. In summary:

1. **Critical integration.** Shared data schemas, one LLM provider, JD-driven queries, complete and bounded candidate ranking, and an `AnalysisService` that connects the JD parser, skill engine and scoring engine.
2. **Missing backend features.** Persistence (SQLite) and `/history`, and health checks. (`POST /analyze`, the new `POST /screen` and the resume pool are done.)
3. **Parsing and extraction.** Robust PDF and section parsing; contact, education and experience extraction; one shared skill taxonomy.
4. **RAG and embeddings.** Cosine similarity, size-bounded chunks, fixed hybrid retrieval, candidate-scoped evidence and grounded explanations, and an evaluation set.
5. **Scoring.** Required vs preferred weighting, scores bounded to 0–100, explanation objects and calibration.
6. **API, security and reliability.** Input validation, error codes, prompt-injection defences, auth, CORS, rate limits and PII-safe logging.
7. **Testing and performance.** Unit, integration and API tests, caching, and CI.
8. **Deployment and docs.** Packaging, Docker, and documentation.

---

## Contributing

**Branches**

| Branch | Purpose |
|---|---|
| `main` | Stable branch |
| `dev` | Integration branch. Open pull requests against `dev`. |
| `feature/<name>` | One branch per feature or fix |

**Workflow**

```bash
git checkout dev && git pull
git checkout -b feature/<your-feature>
# make changes, run the unit tests
git commit -m "Short, descriptive message"
git push -u origin feature/<your-feature>
# open a pull request into dev
```

**Guidelines**

- Keep new modules importable from the repository root (`from src.… import …`).
- Add assertion-based tests for new code. Prefer injecting fakes for the LLM and embedding model so tests run offline.
- Do not commit virtual environments, `__pycache__/`, `.env`, or anything in `storage/` (it is git-ignored).
- Save `requirements.txt` as UTF-8 so dependency changes show up as reviewable diffs. The current file is UTF-16, which git treats as binary.

---

## Team

| Area | Branch | Contributor |
|---|---|---|
| PDF ingestion, RAG module, JD parsing, screening and indexing services | `feature/pdf-ingestion`, `feature/rag-module`, `feature/llm-jd-parser` | haroonpuzhakkal07-pixel |
| Scoring engine | `feature/scoring-system` | AlwinVJ |
| Skill engine | `feature/skill-extract` | Athira Suresh |

---

## License

This project is for educational purposes.