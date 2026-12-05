"""Candidate Pool screening: rank every resume in the pool against a job description.

For each resume (all of them; there is no shortlist that could hide anyone):
    semantic coverage  how much of the JD is covered by the resume (src/rag/coverage.py),
                       mapped to 0..1 with the same calibration as /analyze
    skill coverage     share of the JD's skills found in the resume, required skills
                       weighted more than preferred ones
    relevance          100 x (0.6 x semantic + 0.4 x skills), a pre-screen value
                       that is NOT the detailed /analyze match score and carries no verdict

Skills come from the Groq job-description parse (1 call per new JD, cached and shared with
/analyze). If that is unavailable, the JD's own distinctive words are used instead.
The two best evidence chunks per returned candidate come from the hybrid retriever.
"""
from dataclasses import dataclass

import numpy as np

from configs.settings import settings
from src.analysis.jd_cache import jd_cache as default_jd_cache
from src.analysis.service import validate_job_description
from src.library.store import ResumeLibrary, get_library
from src.rag.bm25_retrieval import BM25Retriever
from src.rag.coverage import jd_chunks, normalise, scale
from src.rag.hybrid_retriever import HybridRetriever
from src.schemas.errors import InvalidInputError, LLMOutputInvalidError, LLMUnavailableError
from src.screening.terms import has_skill, keywords_from_jd, normalise_text, tokens
from src.skill_engine.gap_report import WEIGHTS as REQUIREMENT_WEIGHTS
from src.skill_engine.normalizer import normalize_skills
from src.utils.logger import logger

EVIDENCE_PER_CANDIDATE = 2
EVIDENCE_CHARS = 320


@dataclass
class JobTerms:
    terms: list[str]                 # normalised skills or keywords
    weights: dict[str, float]
    source: str                      # "ai" | "keywords"
    job_title: str | None = None
    required: frozenset = frozenset()


class _PrecomputedDense:
    """A dense 'retriever' over one resume's chunks, using similarities already computed."""

    def __init__(self, chunks, scores):
        self.chunks, self.scores = chunks, scores

    def retrieve(self, query, top_k=3):
        order = np.argsort(-self.scores)[:top_k]
        return [{"chunk_key": self.chunks[i].key, "text": self.chunks[i].text,
                 "section": self.chunks[i].section, "source_file": self.chunks[i].source_file,
                 "semantic_score": float(self.scores[i])} for i in order]


def _snippet(text: str, terms: list[str]) -> str:
    """The chunk trimmed around its first matched term, at most EVIDENCE_CHARS characters."""
    flat = " ".join(text.split())
    if len(flat) <= EVIDENCE_CHARS:
        return flat
    lower = flat.lower()
    hits = [lower.find(t) for t in terms if t and lower.find(t) >= 0]
    start = max(0, min(hits) - 60) if hits else 0
    piece = flat[start:start + EVIDENCE_CHARS]
    return ("…" if start else "") + piece.strip() + "…"


class ScreeningService:
    def __init__(self, library: ResumeLibrary | None = None, llm=None, jd_cache=None):
        self._library = library
        self._llm = llm
        self.jd_cache = jd_cache or default_jd_cache

    @property
    def library(self) -> ResumeLibrary:
        return self._library or get_library()

    # ---------- job terms ----------
    def _job_terms(self, jd_text: str, resume_texts: list[str], warnings: list[str]) -> JobTerms:
        try:
            llm = self._llm
            if llm is None:
                from src.skill_engine.llm_provider import GroqProvider
                llm = GroqProvider()
            profile, _ = self.jd_cache.get(jd_text, llm)
            required = normalize_skills(profile.required_skills)
            preferred = [s for s in normalize_skills(profile.preferred_skills) if s not in required]
            if required or preferred:
                weights = {s: REQUIREMENT_WEIGHTS["required"] for s in required}
                weights.update({s: REQUIREMENT_WEIGHTS["preferred"] for s in preferred})
                return JobTerms(required + preferred, weights, "ai", profile.job_title, frozenset(required))
            warnings.append("No skills were found in the job description; its keywords were used instead.")
        except (LLMUnavailableError, LLMOutputInvalidError) as e:
            logger.warning("Skill extraction for screening unavailable: %s", e.message)
            warnings.append("AI skill extraction was unavailable, so the job description's keywords "
                            "were matched instead.")
        keywords = keywords_from_jd(jd_text, resume_texts)
        return JobTerms(keywords, {k: 1.0 for k in keywords}, "keywords")

    # ---------- main ----------
    def screen(self, job_description: str, top_n: int = 10) -> dict:
        jd_text = validate_job_description(job_description)
        if not any(t not in ("a", "an", "the") for t in tokens(jd_text)):
            raise InvalidInputError("The job description has no searchable content.")
        top_n = max(1, min(int(top_n or 10), settings.SCREEN_MAX_TOP_N))

        library = self.library
        library.sync()
        resumes = library.resumes()
        warnings = []
        skipped = [r for r in library.resumes(include_errors=True) if r.status == "error"]
        if skipped:
            warnings.append(f"{len(skipped)} file(s) in the pool could not be read and were skipped: "
                            + ", ".join(r.file_name for r in skipped[:5]) + ("…" if len(skipped) > 5 else ""))
        if not resumes:
            return {"job_title": None, "total_candidates": 0, "returned": 0, "skill_source": None,
                    "jd_skills": [], "warnings": warnings + ["The candidate pool is empty."], "candidates": []}

        terms = self._job_terms(jd_text, [r.text for r in resumes], warnings)
        model = library.model
        jd_vecs = normalise(model.encode(jd_chunks(jd_text, model.count_tokens)))
        total_weight = sum(terms.weights.values())
        sem_weight, skill_weight = settings.SCREEN_SEMANTIC_WEIGHT, settings.SCREEN_SKILL_WEIGHT
        if not terms.terms:
            sem_weight, skill_weight = 1.0, 0.0
            warnings.append("No usable skills or keywords were found; ranking uses semantic similarity only.")

        scored = []
        for resume in resumes:
            vectors = normalise(library.vectors(resume.resume_id))
            chunk_scores = (jd_vecs @ vectors.T)                    # JD chunk x resume chunk
            raw = float(chunk_scores.max(axis=1).mean()) if vectors.size else 0.0
            semantic = scale(raw)
            text_norm = normalise_text(resume.text)
            skills_norm = normalise_text(resume.sections.get("technical_skills", ""))
            matched = [t for t in terms.terms if has_skill(t, text_norm, skills_norm)]
            skill_cov = (sum(terms.weights[t] for t in matched) / total_weight) if total_weight else 0.0
            relevance = 100 * (sem_weight * semantic + skill_weight * skill_cov)
            scored.append({
                "resume": resume, "relevance": relevance, "semantic": semantic, "raw": raw,
                "skill_coverage": skill_cov, "matched": matched,
                "missing": [t for t in terms.terms if t not in matched],
                "chunk_best": chunk_scores.max(axis=0) if vectors.size else np.zeros(0),
            })

        scored.sort(key=lambda s: (-s["relevance"], -s["raw"], s["resume"].file_name.lower()))
        candidates = []
        for rank, s in enumerate(scored[:top_n], start=1):
            resume = s["resume"]
            relevance = int(round(s["relevance"]))
            candidates.append({
                "rank": rank,
                "resume_id": resume.resume_id,
                "candidate": resume.file_name,          # kept for older frontends
                "file_name": resume.file_name,
                "candidate_name": resume.candidate_name,
                "score": relevance,                     # kept for older frontends (= relevance)
                "relevance": relevance,
                "score_type": "relevance",
                "semantic_similarity": round(s["semantic"], 3),
                "skill_coverage": round(s["skill_coverage"], 3),
                "matched_skills": s["matched"],
                "missing_skills": s["missing"],
                "missing_required_skills": [m for m in s["missing"] if m in terms.required],
                "evidence": self._evidence(resume, s["chunk_best"], terms.terms),
            })

        logger.info("Screened %d resumes (%s terms: %d)", len(scored), terms.source, len(terms.terms))
        return {"job_title": terms.job_title, "total_candidates": len(scored), "returned": len(candidates),
                "skill_source": terms.source, "jd_skills": terms.terms, "warnings": warnings,
                "candidates": candidates}

    # ---------- evidence ----------
    def _evidence(self, resume, chunk_best: np.ndarray, terms: list[str]) -> list[dict]:
        chunks = resume.chunk_objects()
        if not chunks or len(chunk_best) != len(chunks):
            return []
        hybrid = HybridRetriever(_PrecomputedDense(chunks, chunk_best), BM25Retriever(chunks))
        results = hybrid.retrieve(" ".join(terms), top_k=EVIDENCE_PER_CANDIDATE)
        text_terms = [t for t in terms if len(t) > 2]
        evidence = []
        for r in results:
            chunk_norm = normalise_text(r["text"])
            evidence.append({
                "section": r["section"],
                "text": _snippet(r["text"], text_terms),
                "matched_terms": [t for t in terms if has_skill(t, chunk_norm, chunk_norm)],
            })
        return evidence
