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
├── api/
│   ├── main.py                      FastAPI app: GET /, POST /screen, POST /analyze
│   └── schemas.py                   Request/response models
├── configs/
│   └── settings.py                  Embedding model name, retrieval constants
├── data/
│   ├── resumes/                     Resume PDFs to index (6 synthetic samples included)
│   └── job_descriptions/            Sample job description
├── src/
│   ├── parsers/
│   │   ├── pdf_parser.py            PDF → text
│   │   ├── resume_parser.py         Text → {section: text}
│   │   ├── resume_loader.py         Folder of PDFs → parsed resumes
│   │   ├── job_description_parser.py      Keyword-based JD → search query
│   │   └── job_description_parser_llm.py  LLM-based JD → structured JSON
│   ├── rag/
│   │   ├── chunking.py              Sections → Chunk objects
│   │   ├── embedding.py             SentenceTransformer wrapper
│   │   ├── indexing.py              FAISS index + metadata persistence
│   │   ├── retrieval.py             Dense retrieval
│   │   ├── candidate_ranker.py      Chunks → ranked candidates
│   │   ├── bm25_retrieval.py        BM25 keyword retrieval
│   │   ├── hybrid_retriever.py      Dense + BM25 fusion
│   │   ├── reranker.py              Bi-encoder reranker
│   │   ├── cross_encoder_reranker.py  Cross-encoder reranker
│   │   ├── query_expander.py        Static synonym expansion
│   │   ├── context_builder.py       Chunks → context string
│   │   ├── pipeline.py              expand → retrieve → rerank → context
│   │   └── schemas.py               Chunk dataclass
│   ├── services/
│   │   ├── indexing_service.py      Build and save the index
│   │   └── screening_service.py     Rank indexed candidates for a JD
│   ├── skill_engine/                Skill extraction, matching and gap report (see its README)
│   ├── scoring/
│   │   ├── feature_engineering.py   Experience and education match features
│   │   ├── weighted_score.py        Role-based weights, verdict, insights
│   │   └── pipeline.py              score_resume() entry point
│   └── utils/
│       └── logger.py                Shared logger
├── eval/                            Retrieval evaluation set (resumes, JDs, labels)
├── storage/                         Generated index (git-ignored)
├── tests/                           Unit tests and runnable check scripts
└── requirements.txt
```

---

## Getting started

### Prerequisites

- **Python 3.13**. This is the version the team develops on.
- **Git**.
- **Internet access on first run.** The embedding model is downloaded from Hugging Face the first time it is used.
- **A free [Groq API key](https://console.groq.com/keys)**, only for the LLM JD parser and the skill engine. The screening API does not need it.

### 1. Backend Setup

```bash
git clone https://github.com/AlwinVJ/resume_analyzer.git
cd resume_analyzer
git checkout dev
```

### 2. Create and activate a virtual environment

```bash
python -m venv .venv
```

```bash
# Windows (PowerShell)
.venv\Scripts\Activate.ps1

# macOS / Linux
source .venv/bin/activate
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

> On Linux, the pinned `torch` wheel from PyPI includes CUDA libraries and is several GB. If you don't need a GPU, install the CPU build first and then the rest of the requirements:
> `pip install torch --index-url https://download.pytorch.org/whl/cpu`

### 4. (Optional) Add your Groq API key

Copy `.env.example` to `.env` in the repository root and set your key:

```bash
# Windows (PowerShell)
Copy-Item .env.example .env
# macOS / Linux
cp .env.example .env
```

```dotenv
GROQ_API_KEY=gsk_...
GROQ_MODEL=openai/gpt-oss-120b
```

`.env` is git-ignored. Never commit it. Check the setup with `python -m scripts.check_groq` (about 3 requests).

> Run every command in this README from the **repository root**. Modules are imported as `src.…`, `api.…` and `configs.…`, and the storage and data paths are relative to the root.

---

## Running the screening API

### 1. Add resumes

Put resume PDFs in `data/resumes/` (six synthetic samples are there), or upload them later with
`POST /resumes`. Every `.pdf` in that folder is the candidate pool.

### 2. Indexing is automatic

There is nothing to build. At startup and before every screening the pool is compared with the
folder; new, changed and deleted PDFs are picked up and only those are re-embedded. The index lives
in `storage/library/` (git-ignored). To force a full rebuild: `POST /resumes/reindex` or
`python -m scripts.check_indexing_service`.

### 3. Start the server

```bash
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
| `GET` | `/` | Health message |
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
| `DATA_DIR` | `.env` | `./storage` (`/var/data` in Docker) | Root persistent data directory (`uploads/`, `indexes/`, `metadata/`, `cache/`) |
| `HF_HOME` | `.env` | `DATA_DIR/cache/huggingface` | Hugging Face / Sentence-Transformers model cache |
| `RESUME_LIBRARY_DIR` | `.env` | `DATA_DIR/uploads` | Optional override for the candidate pool PDF folder |
| `RESUME_CHUNK_TOKENS`, `JD_CHUNK_TOKENS` | `.env` | `200`, `120` | Chunk sizes (the model reads at most 256 tokens) |
| `SCREEN_SEMANTIC_WEIGHT`, `SCREEN_SKILL_WEIGHT` | `.env` | `0.6`, `0.4` | Relevance blend in `/screen` |

If you change the embedding model or the resume chunk size, the pool is re-embedded automatically on the next start.

---

## Persistent Storage and Render Deployment

### Why persistent storage is necessary

Container filesystems on platforms such as Render are ephemeral: every restart or new deployment replaces the container's writable layer. Without an attached persistent disk, uploaded candidate resumes, extracted resume metadata, embeddings, FAISS indexes, and downloaded Hugging Face model weights would be lost on every restart or redeploy.

### Environment variables (`DATA_DIR` and `HF_HOME`)

All runtime-generated data and model caches are configured centrally in `configs/settings.py`:

- **`DATA_DIR`**: Root directory for persistent application storage.
  - **Production / Docker default**: `/var/data` (set in `Dockerfile`)
  - **Local development default**: `./storage` (resolved relative to the repository root)
- **`HF_HOME`**: Directory for Hugging Face Hub and Sentence Transformers (`all-MiniLM-L6-v2`) model weights.
  - **Production / Docker default**: `/var/data/cache/huggingface`
  - **Local development default**: `<DATA_DIR>/cache/huggingface`

All required subdirectories are created automatically and verified for write access during FastAPI startup.

### Directory structure

```text
<DATA_DIR>/                         # /var/data on Render, ./storage locally
├── uploads/                        # Uploaded candidate PDF resumes (POST /resumes)
├── indexes/
│   ├── embeddings.npz              # Candidate chunk embeddings (float32, no pickle)
│   └── faiss_index.bin             # Persisted FAISS vector index (IndexFlatL2)
├── metadata/
│   └── library.json                # Parsed resume metadata, sections, chunks, SHA-256 hashes
└── cache/
    └── huggingface/                # Cached all-MiniLM-L6-v2 model weights (HF_HOME)
```

### Which data is persisted

- **Uploaded resumes (`uploads/`)**: Validated candidate PDFs stored exclusively on the backend disk (never exposed through Nginx static routes).
- **Candidate index & metadata (`indexes/`, `metadata/`)**: Parsed text, section maps, SHA-256 deduplication records, chunk embeddings, and the FAISS index. On startup, existing files are validated and reused without re-embedding unchanged resumes.
- **Model cache (`cache/huggingface/`)**: Downloaded `all-MiniLM-L6-v2` weights, reused across restarts and deployments.

### Exact Render Dashboard settings

Create a **Web Service** on Render connected to this repository with a **Persistent Disk** attached:

| Setting | Value |
|---|---|
| **Runtime** | `Docker` |
| **Dockerfile Path** | `./Dockerfile` |
| **Docker Build Context Directory** | `.` (repository root) |
| **Health Check Path** | `/api/health` |
| **Persistent Disk Mount Path** | `/var/data` |
| **Persistent Disk Size** | `5 GB` (adjust based on resume pool volume; minimum `1 GB`) |
| **Environment Variable: `DATA_DIR`** | `/var/data` |
| **Environment Variable: `HF_HOME`** | `/var/data/cache/huggingface` |
| **Environment Variable: `GROQ_API_KEY`** | `<your-groq-api-key>` (Secret) |
| **Environment Variable: `GROQ_MODEL`** | `openai/gpt-oss-120b` |

> **Note:** Render mounts the Persistent Disk at runtime (not during `docker build`), and single-instance services should be used when attaching a Persistent Disk.

### Testing persistent storage locally with Docker

Use a host directory bind-mounted to `/var/data` so data survives container deletion and image rebuilds:

```bash
mkdir -p ./local_render_data
docker build -t resume-analyzer .
docker run -d --name resume-analyzer -p 10000:10000 \
  --env-file .env \
  -e DATA_DIR=/var/data \
  -e HF_HOME=/var/data/cache/huggingface \
  -v "$(pwd)/local_render_data:/var/data" \
  resume-analyzer
```

Upload a resume at `http://localhost:10000/`, run screening, then stop/remove the container and start a new container pointing to the same `./local_render_data` bind mount — uploaded resumes, indexes, and model cache persist across replacements.

### Backup, retention, and cleanup

- **No silent auto-deletion:** Starting a new screening request or restarting the server never deletes existing uploaded resumes or indexes.
- **Per-candidate removal:** Administrators or users can remove a candidate via `DELETE /api/resumes/{resume_id}`, which deletes both the PDF under `uploads/` and its entries in `metadata/library.json`, `indexes/embeddings.npz`, and `indexes/faiss_index.bin`.
- **Backups:** Use Render Disk Snapshots in the Render Dashboard (or archive `/var/data/uploads`, `/var/data/metadata`, and `/var/data/indexes`). The `cache/` folder does not need to be backed up because model weights re-download automatically if absent.
- **Manual cleanup:** To reset the entire candidate pool, stop the service (or remove files via Render Shell) and delete files under `/var/data/uploads/`, `/var/data/indexes/`, and `/var/data/metadata/`, or call `POST /api/resumes/reindex` after updating files on disk.

---

## Testing

### Unit tests (offline)

```bash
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

> ⚠️ > Run `pytest` from the repository root to run every automated test. It works offline.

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