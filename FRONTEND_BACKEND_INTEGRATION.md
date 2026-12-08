# Frontend & Backend Integration Guide

This document defines the interface contract between the modern React/TypeScript frontend and the FastAPI backend for the **Resume Analyzer** project.

It is structured to support manual backend implementation and integration, clearly distinguishing between:
1. **Existing Backend Functionality** (already present in the repository)
2. **Frontend Functionality Ready for Integration** (fully built, tested, and waiting to connect)
3. **Proposed Backend Functionality** (endpoints designed according to the Technical Audit Roadmap that still need to be implemented)

---

## 1. Architectural Overview & Request Flow

```
┌────────────────────────────────────────────────────────────────────────┐
│                          React Frontend                                │
│  (Dashboard | 1:1 Analysis | Bulk Screening | Candidate Detail)        │
└─────────────────────────────────┬──────────────────────────────────────┘
                                  │ HTTP / JSON & Multipart
                                  ▼
┌────────────────────────────────────────────────────────────────────────┐
│                          FastAPI Backend                               │
│                                                                        │
│  [Existing Endpoints]                                                  │
│  ├── GET  /                 (Root / Health Ping)                       │
│  └── POST /screen           (Candidate Ranking via FAISS & BM25)       │
│                                                                        │
│  [Proposed Endpoints – Ready in Frontend]                              │
│  ├── POST /resumes          (PDF Upload & Ingestion)                   │
│  ├── GET  /resumes/{id}     (Parsed Resume Profile)                    │
│  ├── POST /analyze          (1:1 Resume vs JD MatchResult)             │
│  ├── POST /screen/batch     (Ad-hoc Multi-PDF Screening)               │
│  └── GET  /history          (Audit & Analysis History)                 │
└─────────────────────────────────┬──────────────────────────────────────┘
                                  │
      ┌───────────────────────────┼──────────────────────────┐
      ▼                           ▼                          ▼
┌───────────────┐         ┌───────────────┐          ┌───────────────┐
│  PDF Parser   │         │ Skill Engine  │          │    Scoring    │
│  (PyMuPDF)    │         │  (LLM/Groq)   │          │    Engine     │
└───────────────┘         └───────────────┘          └───────────────┘
```

---

## 2. Status Matrix of Endpoints

| Endpoint | Method | Frontend State | Backend State | Reference in Audit |
| :--- | :--- | :--- | :--- | :--- |
| `/` | `GET` | ✅ Fully Integrated | ✅ Implemented | `api/main.py` |
| `/screen` | `POST` | 🟡 Needs the relevance display (§3.2) | ✅ Every pool resume ranked; relevance + evidence | RAG review |
| `/analyze` | `POST` | ✅ Integrated | ✅ Multipart upload, or JSON `resume_id` | §15 (P1-07, P2-02), §16.1 |
| `/resumes` | `GET/POST` | 🟡 Types need updating (§3.4) | ✅ List and upload (pool) | §15 (P2-01), §16.1 |
| `/resumes/{id}` | `GET/DELETE` | 🟡 Types need updating (§3.4) | ✅ Detail and delete | §15 (P2-01) |
| `/history` | `GET/POST`| ✅ Local fallback active | ❌ Proposed (needs SQLite DB) | §15 (P2-03) |

---

## 3. Endpoint Specifications

### 3.1. System Health / Root Ping

- **Endpoint**: `/`
- **Method**: `GET`
- **Backend Status**: **EXISTING** (`api/main.py`)
- **Frontend Usage**: Used by `Sidebar.tsx` and `Header.tsx` to detect whether the FastAPI server is running on `http://localhost:8000`.

#### Request
No payload required.

#### Expected Response (`200 OK`)
```json
{
  "message": "Resume Screening API"
}
```

---

### 3.2. Candidate Pool Screening (`/screen`)

- **Endpoint**: `/screen` · **Method**: `POST` · **Backend Status**: **IMPLEMENTED**
- Every readable resume in the pool (`data/resumes/`, plus uploads via `POST /resumes`) is ranked; nothing is cut off by a shortlist.

#### Request Payload
```json
{ "job_description": "Frontend Engineer with React, TypeScript and Next.js…", "top_n": 10 }
```
- `job_description`: 50–20,000 characters, and must contain searchable words.
- `top_n`: 1–100, default 10. It limits how many candidates are returned, not how many are ranked.

#### Response
```json
{
  "job_title": "Frontend Engineer",
  "total_candidates": 30,
  "returned": 10,
  "skill_source": "ai",
  "jd_skills": ["react", "typescript", "next.js", "jest", "cypress"],
  "warnings": [],
  "candidates": [
    {
      "rank": 1,
      "resume_id": "3f9a0c1b2d4e5f60",
      "candidate": "Jordan_Lee_Frontend_Resume.pdf",
      "file_name": "Jordan_Lee_Frontend_Resume.pdf",
      "candidate_name": "Jordan Lee",
      "score": 93,
      "relevance": 93,
      "score_type": "relevance",
      "semantic_similarity": 0.94,
      "skill_coverage": 0.92,
      "matched_skills": ["react", "typescript", "jest"],
      "missing_skills": ["cypress"],
      "missing_required_skills": ["cypress"],
      "evidence": [
        { "section": "technical_skills", "text": "Languages: JavaScript (ES6+), TypeScript…", "matched_terms": ["typescript"] }
      ]
    }
  ]
}
```

#### How the frontend must display it
- **Keep the backend order** (`rank`). Do not re-sort by default.
- Show `relevance` as **"Relevance"** (a pre-screen value 0–100), never as the match score.
- **No verdict** (Strong/Moderate/Weak) for pool rows: verdicts only come from `/analyze`.
- Offer **"Run full analysis"** per candidate: `POST /analyze` with `{ "resume_id", "job_description" }`.
- `score` duplicates `relevance` (0–100) for older clients; do not divide or rescale it.
- Show `warnings` (e.g. unreadable files in the pool, keyword fallback when Groq is unavailable).

#### Error Responses
- `422 INVALID_INPUT`: job description too short/long or without searchable content; `top_n` out of range.
- An empty pool returns `200` with `candidates: []` and a warning.

---

### 3.3. One-to-One Resume Analysis (`/analyze`)

- **Endpoint**: `/analyze`
- **Method**: `POST`
- **Backend Status**: **PROPOSED (Task P2-02 & P1-07)**
- **Frontend Usage**: Powers the `Analyze Resume` view and candidate detailed inspection.

#### Request Option A: JSON Payload (Using Pre-indexed `resume_id`)
```json
{
  "resume_id": "res-uuid-1234",
  "job_description": "Looking for Machine Learning Engineer with NLP..."
}
```

#### Request Option B: Multipart Form Data (Direct File + JD Upload)
- `file`: PDF binary (multipart field `file`)
- `job_description`: string text

#### Expected Response Structure (`MatchResult`)
```json
{
  "final_score": 84.5,
  "verdict": "Strong Match",
  "candidate_name": "Alex Mercer",
  "file_name": "Alex_Mercer_ML_Backend_Resume.pdf",
  "job_title": "Machine Learning Engineer",
  "experience_years": 5,
  "education_level": "Master's Degree in Computer Science",
  "summary": "Strong overall fit for the role with deep expertise in PyTorch, FAISS vector search, and FastAPI.",
  "breakdown": {
    "skill_overlap": 32.0,
    "semantic_similarity": 22.5,
    "experience_match": 22.0,
    "education_match": 8.0
  },
  "insights": [
    "Strong skill overlap in core AI stack (PyTorch, FAISS, Transformers)",
    "High semantic similarity between candidate projects and JD requirements",
    "Experience exceeds required threshold (5 yrs vs 3 yrs required)",
    "Master of Science degree satisfies educational prerequisites"
  ],
  "skill_gap": {
    "resume_skills": ["Python", "PyTorch", "Transformers", "FAISS", "FastAPI", "Docker"],
    "jd_skills": ["Python", "PyTorch", "Transformers", "FAISS", "FastAPI", "Kubernetes", "AWS"],
    "matched_skills": ["Python", "PyTorch", "Transformers", "FAISS", "FastAPI"],
    "missing_skills": [
      { "skill": "Kubernetes", "importance": 0.8, "type": "preferred" },
      { "skill": "AWS SageMaker", "importance": 0.7, "type": "preferred" }
    ],
    "uncertain_skills": [],
    "overlap_ratio": 0.78,
    "weighted_overlap": 0.82,
    "gap_count": 2,
    "evidence_map": {
      "FAISS": {
        "source_section": "experience",
        "quote": "Engineered vector indexing using FAISS IndexFlatIP over 1M+ chunk embeddings"
      }
    },
    "status": "ok",
    "warnings": []
  },
  "evidence": [
    {
      "chunk_id": "chk-01",
      "section": "Work Experience",
      "quote": "Architected hybrid search engine combining dense Sentence-BERT FAISS vectors with sparse BM25 scores",
      "type": "matched"
    }
  ],
  "recommendations": [
    "Elaborate on production container orchestration (Kubernetes).",
    "Include explicit quantitative metrics on model latency and embedding throughput."
  ],
  "warnings": [],
  "created_at": "2026-11-18T20:30:00Z"
}
```

#### Required Fields
- `final_score`: number between 0.0 and 100.0.
- `verdict`: `"Strong Match"` (>=80), `"Moderate Match"` (65–79.99), or `"Weak Match"` (<65). Thresholds are defined once in `get_verdict()` (`src/scoring/weighted_score.py`) and mirrored in `frontend/src/utils/verdict.ts`.
- `breakdown`: object with `skill_overlap`, `semantic_similarity`, `experience_match`, `education_match`.
- `skill_gap`: object with `matched_skills` (list of strings) and `missing_skills` (list of objects with `skill` and `importance`).

#### Error Responses
- `415 Unsupported Media Type`: File uploaded is not a valid PDF.
- `422 Unprocessable Entity`: Corrupt PDF, unparseable text, or missing JD.
- `503 Service Unavailable`: LLM provider (Groq) unreachable.

---

### 3.4. Candidate Pool Management (`/resumes`)

- **Backend Status**: **IMPLEMENTED**. Same PDF checks as `/analyze` (PDF only, 10 MB, 10 pages, readable text).

| Method | Path | Body | Response |
|---|---|---|---|
| `GET` | `/resumes` | — | `{ "total": 30, "resumes": [ResumeSummary] }` (includes unreadable files with `status: "error"` and `error`) |
| `GET` | `/resumes/{resume_id}` | — | `ResumeSummary` + `section_text: { section: text }` |
| `POST` | `/resumes` | multipart `file` | `{ "resume": ResumeSummary, "already_in_pool": false }` (same content uploaded twice → `true`) |
| `DELETE` | `/resumes/{resume_id}` | — | `{ "deleted": "<id>" }`; `404 NOT_FOUND` if unknown |
| `POST` | `/resumes/reindex` | — | `{ "added", "updated", "removed", "errors" }` (normally not needed) |

```json
ResumeSummary = {
  "resume_id": "3f9a0c1b2d4e5f60", "file_name": "Jordan_Lee_Frontend_Resume.pdf",
  "candidate_name": "Jordan Lee", "status": "ok", "error": null,
  "pages": 1, "file_size": 15045, "uploaded_at": "2026-12-04T12:15:10+00:00",
  "chunks": 6, "sections": ["professional_summary", "technical_skills", "experience", "education"]
}
```

---

### 3.5. Analysis History (`/history`)

- **Endpoint**: `/history`
- **Method**: `GET`, `POST`, `DELETE`
- **Backend Status**: **PROPOSED (Task P2-03)**
- **Frontend Current Handling**: Fully functional via `localStorage` sync. When the backend endpoint is provided, `historyApi.ts` automatically switches to server persistence.

#### Expected GET Response (`200 OK`)
```json
[
  {
    "id": "analysis-1731958200000",
    "candidate_name": "Alex Mercer",
    "file_name": "Alex_Mercer_ML_Backend_Resume.pdf",
    "job_title": "Senior Machine Learning & NLP Engineer",
    "score": 85.0,
    "verdict": "Strong Match",
    "date": "2026-11-18 20:30",
    "type": "single",
    "result": { ...MatchResult... }
  }
]
```

---

## 4. How to Test Frontend Integration

### Step 1: Start FastAPI Backend
```bash
# In the root repository directory
venv\Scripts\activate
uvicorn api.main:app --reload --port 8000
```

### Step 2: Configure Frontend Environment
Ensure `frontend/.env` contains:
```env
VITE_API_BASE_URL=http://localhost:8000
```

### Step 3: Run Frontend
```bash
cd frontend
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.
