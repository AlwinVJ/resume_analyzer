# Resume Analyzer

A web application that screens resumes against a job description (JD).
Resume PDFs are parsed into sections, embedded using Sentence
Transformers, indexed with FAISS, and ranked through a FastAPI backend.
The project also includes deeper analysis modules for LLM-based JD
parsing, skill-gap analysis, and weighted resume scoring.

> **Project status: deployed prototype.** The frontend is deployed on
> Vercel and the FastAPI backend is deployed on Render. The live
> application is available below. Scores are intended as
> decision-support signals, not as automated hiring decisions.
>
> **Important:** Candidate Pool screening (`POST /screen`) produces a
> *relevance ranking*. It is not the same as the detailed match score
> returned by `POST /analyze`. Review [Implementation
> status](#implementation-status) and [Known
> limitations](#known-limitations) before relying on results.

## Live Demo

**[Open Resume
Analyzer](https://resume-analyzer-ten-smoky.vercel.app/)**

The application is split across two deployments:

  -------------------------------------------------------------------------------------------------------------
  Component               Platform                Deployment
  ----------------------- ----------------------- -------------------------------------------------------------
  Frontend                Vercel                  [Open live
                                                  application](https://resume-analyzer-ten-smoky.vercel.app/)

  Backend API             Render                  FastAPI service, deployed from the `backend/` directory using
                                                  Docker

  Persistent candidate    S3-compatible object    Configure using the backend environment variables described
  files and indexes       storage                 below
  -------------------------------------------------------------------------------------------------------------

The backend's public Render URL is intentionally not hard-coded in this
README. The frontend uses `VITE_API_BASE_URL` to connect to the deployed
API.

## Contents

-   [How it works](#how-it-works)
-   [Implementation status](#implementation-status)
-   [Tech stack](#tech-stack)
-   [Project structure](#project-structure)
-   [Deployment architecture](#deployment-architecture)
-   [Deployment stages](#deployment-stages)
-   [Configuration](#configuration)
-   [Getting started locally](#getting-started-locally)
-   [Running the screening API](#running-the-screening-api)
-   [Using the standalone modules](#using-the-standalone-modules)
-   [Testing](#testing)
-   [Known limitations](#known-limitations)
-   [Roadmap](#roadmap)
-   [Contributing](#contributing)
-   [Team](#team)
-   [License](#license)

------------------------------------------------------------------------

## How it works

The application has two main workflows that share the embedding model
and text chunker.

### 1. Candidate Pool screening

``` text
Resume PDFs
   |
   v
PDF text extraction
   |
   v
Resume section parsing
   |
   v
Token-aware text chunking
   |
   v
Sentence-Transformer embeddings
   |
   v
FAISS candidate library
   |
   v
POST /screen { job_description, top_n }
   |
   v
Semantic coverage + skill coverage
   |
   v
Ranked candidates + evidence snippets
```

-   PDFs are extracted and divided into resume sections.
-   Text is split into chunks of up to 200 tokens, with a one-line
    overlap. The embedding model supports up to 256 tokens.
-   `all-MiniLM-L6-v2` generates normalized 384-dimensional embeddings.
-   The candidate library persists resume metadata and vector indexes.
-   Before screening, the library detects new, modified, or deleted PDFs
    and updates the index.
-   Every readable candidate is ranked using semantic coverage and skill
    coverage.

The screening relevance score is calculated as:

`Relevance = 60% semantic coverage + 40% skill coverage`

Required skills carry more weight than preferred skills. The API returns
the requested top candidates, with evidence snippets retrieved using
dense and BM25-based retrieval.

### 2. Detailed analysis

``` text
POST /analyze
   |
   +--> LLM job-description parser
   |
   +--> Skill-gap analysis
   |
   +--> Experience and education analysis
   |
   +--> Weighted scoring engine
   |
   v
MatchResult: score, verdict, breakdown, evidence and recommendations
```

Detailed analysis combines these modules:

-   `JobDescriptionParserLLM.parse(jd)` extracts the job title,
    experience requirements, skills, and education.
-   `SkillPipeline.run(sections, jd)` identifies matched, missing, and
    uncertain skills with evidence.
-   `score_resume(resume_data, jd_data)` calculates a score, verdict,
    feature breakdown, and insights.

The detailed analysis endpoint requires a working Groq API key.

------------------------------------------------------------------------

## Implementation status

  ---------------------------------------------------------------------------------------------
  Component               Location                                      Status
  ----------------------- --------------------------------------------- -----------------------
  PDF text extraction     `src/parsers/pdf_parser.py`                   Works for text-based
                                                                        PDFs

  Resume section parsing  `src/parsers/resume_parser.py`                Partial: recognizes a
                                                                        defined set of section
                                                                        headers

  Batch resume loading    `src/parsers/resume_loader.py`                Implemented

  Embedding model and     `src/rag/embedding.py`, `src/rag/chunking.py` Implemented
  chunking                                                              

  Candidate pool and      `src/library/store.py`                        Implemented
  automatic indexing                                                    

  Candidate Pool          `src/screening/`                              Implemented:
  screening                                                             `POST /screen`

  Hybrid retrieval        `src/rag/hybrid_retriever.py`                 Implemented for
                                                                        screening evidence

  Retrieval evaluation    `eval/`, `scripts/evaluate_retrieval.py`      Implemented: synthetic
  set                                                                   evaluation set

  LLM JD parser           `src/parsers/job_description_parser_llm.py`   Integrated in
                                                                        `POST /analyze`;
                                                                        requires Groq

  Skill engine            `src/skill_engine/`                           Integrated in
                                                                        `POST /analyze`;
                                                                        requires Groq

  Scoring engine          `src/scoring/`                                Integrated in
                                                                        `POST /analyze`

  Other RAG modules       `src/rag/`                                    Some modules are
                                                                        implemented but not
                                                                        integrated into API
                                                                        routes

  Resume upload and       `api/main.py`                                 Implemented
  individual analysis                                                   

  Persistent storage      `src/library/`, storage adapter               Requires valid
                                                                        S3-compatible
                                                                        production
                                                                        configuration
  ---------------------------------------------------------------------------------------------

------------------------------------------------------------------------

## Tech stack

  -----------------------------------------------------------------------
  Area                                Technology
  ----------------------------------- -----------------------------------
  Language                            Python 3.13

  Frontend                            React, TypeScript, Vite

  API                                 FastAPI, Uvicorn, Pydantic

  PDF parsing                         PyMuPDF

  Embeddings                          Sentence-Transformers,
                                      `all-MiniLM-L6-v2`

  Vector search                       FAISS CPU

  Keyword retrieval                   rank-bm25

  LLM                                 Groq API, `openai/gpt-oss-120b` by
                                      default

  Frontend hosting                    Vercel

  Backend hosting                     Render Docker Web Service

  Persistent object storage           S3-compatible storage (for example,
                                      Cloudflare R2)
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## Project structure

``` text
resume_analyzer/
├── frontend/                         React + TypeScript + Vite SPA
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── services/api/             Centralized API client
│   │   ├── types/
│   │   ├── utils/
│   │   └── views/
│   ├── Dockerfile                    Local container testing
│   ├── nginx.conf
│   ├── vercel.json                   Vercel SPA rewrite
│   ├── .env.example
│   └── package.json
│
├── backend/                          FastAPI service
│   ├── api/                          API routes, schemas and errors
│   ├── configs/                      Centralized settings
│   ├── data/                         Local sample data
│   ├── src/
│   │   ├── analysis/
│   │   ├── library/
│   │   ├── parsers/
│   │   ├── rag/
│   │   ├── schemas/
│   │   ├── scoring/
│   │   ├── screening/
│   │   ├── skill_engine/
│   │   └── utils/
│   ├── scripts/
│   ├── tests/
│   ├── Dockerfile                    Render deployment image
│   ├── .dockerignore
│   ├── .env.example
│   └── requirements.txt
│
├── eval/                             Synthetic retrieval evaluation data
├── docs/                             Audit and project documentation
└── README.md
```

------------------------------------------------------------------------

## Deployment architecture

The frontend and backend are deployed independently. The browser loads
the Vite application from Vercel, and the frontend makes HTTPS requests
to the FastAPI service hosted on Render.

``` text
                  GitHub repository
                         |
                       main
                         |
              +----------+----------+
              |                     |
              v                     v
        Vercel project         Render Web Service
        Root: frontend          Docker context: backend
              |                     |
        React + Vite             FastAPI + Uvicorn
              |                     |
              +------ HTTPS API ----+
                                    |
                         +----------+----------+
                         |                     |
                         v                     v
                  Groq API             S3-compatible storage
                                      resumes, metadata, indexes
```

### Production URLs

  Service             URL
  ------------------- -----------------------------------------------
  Live frontend       https://resume-analyzer-ten-smoky.vercel.app/
  Backend API         Set by the Render service
  API documentation   `<RENDER_BACKEND_URL>/docs`
  Health check        `<RENDER_BACKEND_URL>/health`
  Readiness check     `<RENDER_BACKEND_URL>/ready`

Replace `<RENDER_BACKEND_URL>` with the actual public URL shown in the
Render dashboard when sharing direct API links.

------------------------------------------------------------------------

## Deployment stages

The following stages describe the production deployment process used for
this project.

### Stage 1: Prepare the production branch

All deployment changes should be merged into the stable `main` branch
before production deployment.

``` bash
git checkout main
git pull origin main
git status
```

Keep `dev` as the integration branch and use feature branches for
ongoing development. Deploy production from `main` so that the deployed
application corresponds to the stable codebase.

### Stage 2: Deploy the backend on Render

1.  Open the [Render Dashboard](https://dashboard.render.com/).
2.  Select **New → Web Service** and connect the GitHub repository.
3.  Select the `main` branch.
4.  Configure the service:

  -----------------------------------------------------------------------
  Render setting                      Value
  ----------------------------------- -----------------------------------
  Runtime                             Docker

  Branch                              `main`

  Root directory                      `backend` (if using a root
                                      directory)

  Dockerfile path                     `Dockerfile` relative to the root
                                      directory, or `backend/Dockerfile`
                                      from repository root

  Docker build context                `backend`

  Health check path                   `/health`
  -----------------------------------------------------------------------

5.  Add the backend environment variables listed in [Backend
    configuration](#backend-configuration).
6.  Deploy the service.
7.  Verify the public `/health` endpoint. Then check `/ready` to confirm
    storage readiness.

**Note:** Render's Docker root-directory and Dockerfile-path fields are
relative to the configured build context/root directory. Configure them
consistently: either set the root directory to `backend` and use
`Dockerfile`, or use the repository root as context and specify
`backend/Dockerfile` with `backend` as the Docker build context where
supported.

### Stage 3: Configure persistent object storage

Render Free services use an ephemeral filesystem. Files written only to
the container can be lost when the service restarts, redeploys, or spins
down.

For a persistent candidate pool, configure an S3-compatible object store
(for example, Cloudflare R2, AWS S3, Backblaze B2, or MinIO). Create a
bucket and credentials with the permissions required by the application.
Add the bucket details as Render environment variables.

The application uses the configured storage prefix for persistent
candidate data:

``` text
<S3_PREFIX>/
├── resumes/                 Uploaded candidate PDFs
├── indexes/
│   ├── embeddings.npz
│   └── faiss_index.bin
└── metadata/
    └── library.json
```

The local `STORAGE_DIR` is used for temporary files and model cache in
this deployment configuration; it must not be treated as durable
storage.

### Stage 4: Deploy the frontend on Vercel

1.  Open the [Vercel Dashboard](https://vercel.com/dashboard).
2.  Import `AlwinVJ/resume_analyzer` from GitHub.
3.  Select `main` as the production branch.
4.  Configure the project:

  -----------------------------------------------------------------------
  Vercel setting                      Value
  ----------------------------------- -----------------------------------
  Framework preset                    Vite

  Root directory                      `frontend`

  Build command                       `npm run build`

  Output directory                    `dist`

  Install command                     `npm install` or the detected
                                      package-manager command
  -----------------------------------------------------------------------

5.  Add the frontend environment variable:

``` env
VITE_API_BASE_URL=https://<your-render-backend>.onrender.com
```

Use the actual Render service URL, without a trailing slash. Set it for
the Production environment and redeploy after changing it.

### Stage 5: Connect frontend and backend with CORS

After Vercel creates the production domain, copy the exact frontend
origin and add it to the Render backend environment:

``` env
FRONTEND_ORIGINS=https://resume-analyzer-ten-smoky.vercel.app
```

Do not add a trailing slash. If multiple frontend origins are needed,
use the comma-separated format supported by the backend configuration.
The backend intentionally rejects wildcard origins.

Save the environment variable and allow Render to restart/redeploy the
service.

### Stage 6: Verify the production application

1.  Open the [live
    application](https://resume-analyzer-ten-smoky.vercel.app/).
2.  Confirm the frontend loads.
3.  Open browser Developer Tools → **Network**.
4.  Confirm API requests target the Render backend URL, not `localhost`.
5.  Test resume upload, candidate indexing, screening, and detailed
    analysis.
6.  Check Render logs if requests fail.

### Stage 7: Automatic deployments

Configure both Vercel and Render to deploy from `main`.

-   A push to `main` triggers the configured Vercel deployment.
-   A push to `main` triggers the configured Render deployment.
-   Preview deployments can use separate environment settings. Because
    backend CORS uses an explicit allowlist, add preview origins
    individually or use a separate staging backend.

------------------------------------------------------------------------

## Configuration

### Frontend configuration

Create `frontend/.env` for local development:

``` env
VITE_API_BASE_URL=http://localhost:8000
```

In Vercel, set the same variable to the public Render backend URL:

``` env
VITE_API_BASE_URL=https://<your-render-backend>.onrender.com
```

Only public configuration belongs in `VITE_*` variables. Vite embeds
these values in the browser bundle.

### Backend configuration

Copy `backend/.env.example` to `backend/.env` for local development and
configure the required values.

  -----------------------------------------------------------------------
  Variable                            Purpose
  ----------------------------------- -----------------------------------
  `ENVIRONMENT`                       Set to `production` on Render

  `GROQ_API_KEY`                      Secret key for LLM features

  `GROQ_MODEL`                        Groq model name; default is
                                      `openai/gpt-oss-120b`

  `GROQ_BASE_URL`                     Groq API base URL

  `STORAGE_BACKEND`                   `local` for local development; `s3`
                                      for persistent object storage

  `STORAGE_DIR`                       Local scratch and cache directory

  `HF_HOME`                           Hugging Face model cache directory

  `S3_BUCKET`                         Object-storage bucket name

  `S3_ENDPOINT_URL`                   S3-compatible endpoint

  `S3_REGION`                         Provider region; Cloudflare R2 uses
                                      `auto`

  `S3_ACCESS_KEY_ID`                  Secret access key ID

  `S3_SECRET_ACCESS_KEY`              Secret access key

  `S3_PREFIX`                         Prefix for application objects

  `FRONTEND_ORIGINS`                  Comma-separated trusted frontend
                                      origins

  `WARM_UP_ON_START`                  Keep `false` for lazy model loading

  `MAX_CONCURRENT_INFERENCE`          Limit concurrent inference;
                                      recommended `1` on Render Free

  `MAX_POOL_RESUMES`                  Candidate pool size limit;
                                      default/recommended value `100`
  -----------------------------------------------------------------------

Render injects `PORT` automatically. Do not expose Groq or S3
credentials in frontend environment variables or commit `.env` files.

------------------------------------------------------------------------

## Getting started locally

### Prerequisites

-   Python 3.13
-   Node.js 22+
-   Git
-   Internet access on first run to download the embedding model
-   A Groq API key for LLM-powered JD parsing and detailed analysis

### 1. Clone the repository

``` bash
git clone https://github.com/AlwinVJ/resume_analyzer.git
cd resume_analyzer
git checkout main
```

### 2. Set up the backend

``` bash
python -m venv .venv
```

Activate the environment:

``` powershell
# Windows PowerShell
.venv\Scripts\Activate.ps1
```

``` bash
# macOS / Linux
source .venv/bin/activate
```

Install dependencies:

``` bash
cd backend
pip install -r requirements.txt
```

On Linux, install the CPU-only PyTorch wheel first if required by the
deployment/development environment:

``` bash
pip install torch==2.11.0 --index-url https://download.pytorch.org/whl/cpu
```

Copy the environment example and add your Groq key:

``` powershell
# Windows PowerShell
Copy-Item .env.example .env
```

``` bash
# macOS / Linux
cp .env.example .env
```

Start FastAPI from the `backend/` directory:

``` bash
uvicorn api.main:app --reload --host 0.0.0.0 --port 8000
```

API documentation: http://127.0.0.1:8000/docs

### 3. Set up the frontend

Open a second terminal:

``` bash
cd frontend
```

Create the local environment file:

``` powershell
# Windows PowerShell
Copy-Item .env.example .env
```

``` bash
# macOS / Linux
cp .env.example .env
```

Install dependencies and start Vite:

``` bash
npm ci
npm run dev
```

Open the local URL printed by Vite (typically http://localhost:5173).

### 4. Run with Docker (optional)

Build the backend image from the repository root:

``` bash
docker build -t resume-analyzer-backend -f backend/Dockerfile backend
```

Run it with an environment file:

``` bash
docker run --rm --name resume-analyzer-backend -p 8000:8000 \
  --env-file backend/.env \
  resume-analyzer-backend
```

Build the frontend image for local container testing:

``` bash
docker build -t resume-analyzer-frontend \
  --build-arg VITE_API_BASE_URL=http://localhost:8000 \
  frontend
```

Run it:

``` bash
docker run --rm --name resume-analyzer-frontend -p 8080:80 \
  resume-analyzer-frontend
```

The frontend Docker image is intended for local container testing.
Production frontend hosting uses Vercel's native Vite build.

------------------------------------------------------------------------

## Running the screening API

### Candidate pool

Upload PDFs using `POST /resumes`, or place local PDFs in the configured
local storage directory during development. The library sync process
detects new or changed files and updates the index.

To force a full re-index:

``` bash
curl -X POST http://127.0.0.1:8000/resumes/reindex
```

### Screen candidates

``` bash
curl -X POST http://127.0.0.1:8000/screen \
  -H "Content-Type: application/json" \
  -d '{"job_description":"Frontend Engineer with React, TypeScript and Next.js. Jest and Cypress testing. 3+ years.","top_n":5}'
```

Example response shape:

``` json
{
  "job_title": "Frontend Engineer",
  "total_candidates": 6,
  "returned": 5,
  "skill_source": "ai",
  "jd_skills": ["react", "typescript", "next.js", "jest", "cypress"],
  "warnings": [],
  "candidates": [
    {
      "rank": 1,
      "resume_id": "3f9a...",
      "file_name": "Jordan_Lee_Frontend_Resume.pdf",
      "candidate_name": "Jordan Lee",
      "relevance": 93,
      "score": 93,
      "score_type": "relevance",
      "semantic_similarity": 0.94,
      "skill_coverage": 0.92,
      "matched_skills": ["react", "typescript", "jest"],
      "missing_skills": ["cypress"],
      "missing_required_skills": ["cypress"],
      "evidence": [
        {
          "section": "technical_skills",
          "text": "Languages: JavaScript (ES6+), TypeScript...",
          "matched_terms": ["typescript"]
        }
      ]
    }
  ]
}
```

`relevance` is the pre-screen ranking value (0--100), calculated from
semantic and skill coverage. It is not the detailed `/analyze` match
score. `top_n` limits the number returned; the service ranks all
readable resumes in the pool.

### API endpoints

  ------------------------------------------------------------------------
  Method                  Path                     Description
  ----------------------- ------------------------ -----------------------
  `GET`                   `/`                      Root API status

  `GET`                   `/health`                Lightweight liveness
                                                   check

  `GET`                   `/ready`                 Readiness check,
                                                   including storage
                                                   status

  `POST`                  `/screen`                Rank candidate pool
                                                   against a JD

  `GET`                   `/resumes`               List candidate pool

  `GET`                   `/resumes/{resume_id}`   Retrieve one
                                                   candidate's parsed data

  `POST`                  `/resumes`               Upload and index a PDF

  `DELETE`                `/resumes/{resume_id}`   Remove a candidate

  `POST`                  `/resumes/reindex`       Rebuild the candidate
                                                   index

  `POST`                  `/analyze`               Detailed analysis of an
                                                   uploaded PDF or pool
                                                   resume
  ------------------------------------------------------------------------

### Detailed analysis

`POST /analyze` accepts either a PDF upload with `multipart/form-data`
or a JSON request referencing an existing `resume_id`, together with a
job description.

For a local PDF upload:

``` bash
curl -X POST http://127.0.0.1:8000/analyze \
  -F "file=@backend/data/resumes/Alex_Mercer_ML_Backend_Resume.pdf" \
  -F "job_description=Machine Learning Engineer with Python, Scikit-learn and FastAPI..."
```

The response includes a score and verdict, feature breakdown, skill
gaps, experience and education analysis, evidence, and recommendations.
The LLM-powered analysis requires a valid Groq API key.

------------------------------------------------------------------------

## Using the standalone modules

Some modules can also be used directly from Python.

### Parse a resume

``` python
from src.parsers.pdf_parser import PDFParser
from src.parsers.resume_parser import ResumeParser

text = PDFParser.extract_text("data/resumes/Alex_Mercer_ML_Backend_Resume.pdf")
sections = ResumeParser.parse(text)
```

### Parse a job description

``` python
from src.parsers.job_description_parser_llm import JobDescriptionParserLLM

jd_text = open("data/job_descriptions/sample_jd.txt", encoding="utf-8").read()
jd = JobDescriptionParserLLM.parse(jd_text)
print(jd)
```

### Run skill-gap analysis

``` python
from src.skill_engine import SkillPipeline

report = SkillPipeline().run(sections, jd)
print(report.to_dict())
```

### Run weighted scoring

``` python
from src.scoring.pipeline import score_resume

result = score_resume(
    resume_data={
        "relevant_experience": 2,
        "education": [{"degree": "Bachelor's", "field": "Computer Science"}],
        "skill_overlap": 0.80,
        "semantic_similarity": 0.75
    },
    jd_data={
        "required_experience": 3,
        "required_degree": "Bachelor's",
        "required_field": "Computer Science"
    }
)

print(result)
```

The scoring module expects structured inputs. Its output should not be
interpreted as a validated hiring decision.

------------------------------------------------------------------------

## Testing

Run the backend unit tests from the `backend/` directory:

``` bash
pytest
```

The automated tests use fake LLM and HTTP layers where appropriate, so
the unit test suite is designed to run offline.

Additional manual check scripts are available under `backend/scripts/`
and `backend/tests/`. Some require a Groq API key or a model download.
Run scripts from the backend directory as Python modules where
applicable.

Examples include:

``` bash
python -m scripts.check_pdf_parser
python -m scripts.check_resume_parser
python -m scripts.check_groq
python -m scripts.check_analyze
python -m scripts.check_indexing_service
python -m scripts.check_screening_service
python -m scripts.evaluate_retrieval
```

------------------------------------------------------------------------

## Known limitations

-   **Prototype, not an automated hiring decision system.** Human review
    is required.
-   **Candidate Pool relevance is a pre-screen.** It is not the detailed
    `/analyze` match score and does not carry the same verdict.
-   **Keyword-stuffed resumes:** A resume listing many technologies
    without demonstrating their use may receive an inflated
    skill-coverage score.
-   **Resume parsing:** Section recognition relies on known headers.
    Scanned PDFs and corrupt PDFs cannot be processed by the text-based
    parser.
-   **Semantic score calibration:** Similarity calibration values are
    estimates and should be evaluated on representative, anonymized
    data.
-   **LLM provider limits:** Groq rate limits can affect JD parsing and
    detailed analysis. The API may return a service-unavailable response
    when retries are exhausted.
-   **No authentication:** The prototype does not provide user
    authentication or role-based access control. Do not upload
    confidential or sensitive resumes to a publicly accessible
    deployment.
-   **No durable analysis history:** The project does not currently
    provide a complete persistent analysis-history database/API.
-   **Render Free cold starts and memory:** Free instances can sleep
    when idle and have limited RAM. The first model-backed request after
    a cold start may take substantially longer while the embedding model
    is initialized/downloaded.
-   **Ephemeral local filesystem:** Persistent candidate data must use
    the configured S3-compatible object storage. `/tmp` is for temporary
    files and model cache, not durable data.
-   **Synthetic evaluation data:** Retrieval evaluation uses synthetic
    resumes and job descriptions. Performance on synthetic data does not
    guarantee equivalent performance on real-world resumes.

------------------------------------------------------------------------

## Roadmap

1.  Improve resume parsing, including contact details, varied section
    headings, education, and experience extraction.
2.  Improve skill taxonomy, evidence grounding, and
    required-versus-preferred skill handling.
3.  Expand evaluation using anonymized, representative resumes and job
    descriptions.
4.  Improve scoring calibration and explainability.
5.  Add authentication, authorization, rate limiting, and privacy
    controls.
6.  Add a persistent database and a complete analysis-history workflow.
7.  Integrate and evaluate additional RAG components where they provide
    measurable value.
8.  Improve monitoring, deployment reliability, and performance under
    realistic workloads.

------------------------------------------------------------------------

## Contributing

### Branch strategy

  Branch             Purpose
  ------------------ ----------------------------------------------
  `main`             Stable branch used for production deployment
  `dev`              Integration branch
  `feature/<name>`   Individual feature or fix

### Workflow

``` bash
git checkout dev
git pull origin dev
git checkout -b feature/<your-feature>

# Make changes and run tests

git add .
git commit -m "Short, descriptive message"
git push -u origin feature/<your-feature>
```

Open a pull request targeting `dev`. Once changes have been reviewed and
merged into `main`, the production deployment platforms can build from
`main`.

Do not commit virtual environments, `__pycache__/`, `.env` files,
credentials, uploaded resumes, or local storage artifacts.

------------------------------------------------------------------------

## Team

  ----------------------------------------------------------------------------
  Area                    Branch(es)                 Contributor
  ----------------------- -------------------------- -------------------------
  PDF ingestion, RAG, JD  `feature/pdf-ingestion`,   haroonpuzhakkal07-pixel
  parsing, screening, and `feature/rag-module`,      
  indexing                `feature/llm-jd-parser`    

  Scoring engine          `feature/scoring-system`   AlwinVJ

  Skill engine            `feature/skill-extract`    Athira Suresh
  ----------------------------------------------------------------------------

------------------------------------------------------------------------

## License

This project is for educational purposes.

