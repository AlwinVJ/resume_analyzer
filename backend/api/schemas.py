from pydantic import BaseModel, Field


class ScreeningRequest(BaseModel):
    job_description: str
    top_n: int = Field(10, ge=1, le=100, description="How many ranked candidates to return")


class EvidenceSnippet(BaseModel):
    section: str
    text: str
    matched_terms: list[str] = []


class CandidateResponse(BaseModel):
    rank: int
    resume_id: str
    candidate: str                      # file name (kept for older frontends)
    file_name: str
    candidate_name: str
    score: float                        # = relevance (kept for older frontends)
    relevance: int = Field(description="Pre-screen relevance 0-100; not the /analyze match score")
    score_type: str = "relevance"
    semantic_similarity: float
    skill_coverage: float
    matched_skills: list[str] = []
    missing_skills: list[str] = []
    missing_required_skills: list[str] = []
    evidence: list[EvidenceSnippet] = []


class ScreeningResponse(BaseModel):
    job_title: str | None = None
    total_candidates: int = 0           # resumes ranked (the whole pool)
    returned: int = 0
    skill_source: str | None = None     # "ai" (Groq JD parse) | "keywords" (fallback)
    jd_skills: list[str] = []
    warnings: list[str] = []
    candidates: list[CandidateResponse]


class ResumeSummary(BaseModel):
    resume_id: str
    file_name: str
    candidate_name: str
    status: str                         # ok | error | duplicate
    error: str | None = None
    pages: int = 0
    file_size: int = 0
    uploaded_at: str = ""
    chunks: int = 0
    sections: list[str] = []


class ResumeDetail(ResumeSummary):
    section_text: dict[str, str] = {}


class UploadResumeResponse(BaseModel):
    resume: ResumeSummary
    already_in_pool: bool


class PoolResponse(BaseModel):
    total: int
    resumes: list[ResumeSummary]


class ReindexResponse(BaseModel):
    added: int
    updated: int
    removed: int
    errors: int
