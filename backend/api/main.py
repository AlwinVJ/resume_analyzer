import gc
import threading
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from api.errors import register_error_handlers
from api.schemas import (
    PoolResponse,
    ReindexResponse,
    ResumeDetail,
    ResumeSummary,
    ScreeningRequest,
    ScreeningResponse,
    UploadResumeResponse,
)
from configs.settings import settings
from src.analysis.pdf_text import read_limited
from src.analysis.service import AnalysisService
from src.library.store import get_library
from src.rag.embedding import get_embedding_model, get_model_status
from src.schemas.errors import AppError, InvalidInputError, ServerBusyError
from src.schemas.match import MatchResult
from src.screening.service import ScreeningService
from src.utils.logger import logger

_warm_up_state = "pending"
_warm_up_error: str | None = None
_lifespan_started = False
_inference_semaphore = threading.BoundedSemaphore(max(1, settings.MAX_CONCURRENT_INFERENCE))


def _run_with_inference_guard(fn, *args, **kwargs):
    """Serialize heavy PDF/ML work to stay safely within the 512 MB Render Free memory limit."""
    acquired = _inference_semaphore.acquire(timeout=settings.INFERENCE_ACQUIRE_TIMEOUT_S)
    if not acquired:
        raise ServerBusyError(
            "The server is currently busy processing another resume. Please retry in a few seconds.",
            retry_after=5,
        )
    try:
        return fn(*args, **kwargs)
    finally:
        _inference_semaphore.release()
        gc.collect()


def _warm_up() -> None:
    """Load the embedding model and index the pool in the background, so the first request is fast."""
    global _warm_up_state, _warm_up_error
    _warm_up_state = "running"
    _warm_up_error = None
    try:
        get_embedding_model()
        get_library().sync()
        _warm_up_state = "ready"
    except Exception as e:  # the API still starts; the error shows up on /ready or the first request
        _warm_up_state = "failed"
        _warm_up_error = str(e)
        logger.warning("Warm-up failed: %s", e)


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _lifespan_started, _warm_up_state
    _lifespan_started = True
    settings.ensure_storage_dirs()
    if settings.WARM_UP_ON_START:
        threading.Thread(target=_warm_up, daemon=True).start()
    else:
        _warm_up_state = "skipped"
    yield


app = FastAPI(
    title="Resume Analyzer API",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Accept", "Authorization", "Content-Type", "X-Requested-With"],
)

register_error_handlers(app)

analysis_service = AnalysisService()
screening_service = ScreeningService()


def _unexpected(what: str, e: Exception):
    # Raised as an AppError so the response keeps its CORS headers and a readable message.
    logger.exception("Unexpected error while %s", what)
    return AppError(f"Something went wrong while {what}. Please try again.")


@app.get("/")
def root():
    return {
        "message": "Resume Screening API"
    }

@app.get("/health")
def health_check():
    """Lightweight liveness probe; never loads models or blocks on disk sync."""
    return {
        "status": "healthy"
    }


@app.get("/ready")
def readiness_check():
    """Readiness probe reporting storage writability and model initialization state."""
    storage_ready = settings.is_storage_ready()
    model_status = get_model_status()
    model_init = "eager" if settings.WARM_UP_ON_START else "lazy"

    if not storage_ready:
        return JSONResponse(
            status_code=503,
            content={
                "status": "not_ready",
                "storage_ready": False,
                "model_init": model_init,
                "model_loaded": model_status["loaded"],
                "warm_up_state": _warm_up_state,
            },
        )

    if _lifespan_started and settings.WARM_UP_ON_START and _warm_up_state in ("pending", "running", "failed"):
        return JSONResponse(
            status_code=503,
            content={
                "status": "not_ready",
                "storage_ready": True,
                "model_init": model_init,
                "model_loaded": model_status["loaded"],
                "warm_up_state": _warm_up_state,
                "error": _warm_up_error,
            },
        )

    return {
        "status": "ready",
        "storage_backend": settings.STORAGE_BACKEND,
        "storage_ready": True,
        "model_init": model_init,
        "model_loaded": model_status["loaded"],
        "warm_up_state": _warm_up_state,
    }

# ---------- Candidate Pool ----------

@app.post("/screen", response_model=ScreeningResponse)
def screen_candidates(request: ScreeningRequest):
    """Rank every resume in the pool against a job description (pre-screen relevance)."""
    try:
        return _run_with_inference_guard(screening_service.screen, request.job_description, request.top_n)
    except AppError:
        raise
    except Exception as e:
        raise _unexpected("screening the candidate pool", e) from e


@app.get("/resumes", response_model=PoolResponse)
def list_resumes():
    library = get_library()
    _run_with_inference_guard(library.sync)
    resumes = [ResumeSummary(**r.summary()) for r in library.resumes(include_errors=True)]
    return PoolResponse(total=sum(r.status == "ok" for r in resumes), resumes=resumes)


@app.get("/resumes/{resume_id}", response_model=ResumeDetail)
def get_resume(resume_id: str):
    resume = _run_with_inference_guard(get_library().get, resume_id)
    return ResumeDetail(**resume.summary(), section_text=resume.sections)


@app.post("/resumes", response_model=UploadResumeResponse)
def upload_resume(file: UploadFile | None = File(None)):
    """Add a PDF to the candidate pool; it is indexed immediately."""
    if file is None:
        raise InvalidInputError("Upload a resume as a PDF file (form field 'file').")
    try:
        resume, existed = _run_with_inference_guard(get_library().add, read_limited(file.file), file.filename)
        return UploadResumeResponse(resume=ResumeSummary(**resume.summary()), already_in_pool=existed)
    except AppError:
        raise
    except Exception as e:
        raise _unexpected("adding the resume to the pool", e) from e


@app.delete("/resumes/{resume_id}")
def delete_resume(resume_id: str):
    _run_with_inference_guard(get_library().delete, resume_id)
    return {"deleted": resume_id}


@app.post("/resumes/reindex", response_model=ReindexResponse)
def reindex_resumes():
    """Re-read and re-embed every PDF in the pool (normally not needed: indexing is automatic)."""
    return ReindexResponse(**_run_with_inference_guard(get_library().rebuild))


# ---------- Detailed analysis ----------

@app.post(
    "/analyze",
    response_model=MatchResult,
    openapi_extra={"requestBody": {"content": {
        "multipart/form-data": {"schema": {"type": "object", "required": ["file", "job_description"],
            "properties": {"file": {"type": "string", "format": "binary"},
                           "job_description": {"type": "string"}}}},
        "application/json": {"schema": {"type": "object", "required": ["resume_id", "job_description"],
            "properties": {"resume_id": {"type": "string"}, "job_description": {"type": "string"}}}},
    }}},
)
async def analyze_resume(request: Request):
    """Analyse one resume against a job description.

    * multipart/form-data: `file` (PDF) + `job_description`
    * application/json: `{"resume_id": "<id from the candidate pool>", "job_description": "..."}`
    """
    deadline = time.monotonic() + settings.ANALYSIS_LLM_BUDGET_S
    content_type = request.headers.get("content-type", "")
    try:
        if content_type.startswith("application/json"):
            try:
                body = await request.json()
            except ValueError:
                raise InvalidInputError("The request body is not valid JSON.")
            body = body if isinstance(body, dict) else {}
            resume_id, job_description = body.get("resume_id"), body.get("job_description")
            if not resume_id:
                raise InvalidInputError("Send 'resume_id' (from the candidate pool) or upload a PDF file.")
            data, file_name = await run_in_threadpool(get_library().read_pdf, str(resume_id))
        else:
            form = await request.form()
            file, job_description = form.get("file"), form.get("job_description")
            job_description = job_description if isinstance(job_description, str) else None
            if file is None or isinstance(file, str):
                raise InvalidInputError("Upload a resume as a PDF file (form field 'file').")
            data = await run_in_threadpool(read_limited, file.file)
            file_name = file.filename
        return await run_in_threadpool(
            _run_with_inference_guard, analysis_service.analyze, data, file_name, job_description,
            deadline=deadline,
        )
    except AppError:
        raise
    except Exception as e:
        raise _unexpected("analysing this resume", e) from e
