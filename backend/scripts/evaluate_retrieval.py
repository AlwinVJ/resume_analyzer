"""Measure Candidate Pool ranking quality on the labelled evaluation set (eval/).

    python -m scripts.evaluate_retrieval                  # new ranking, offline JD skills
    python -m scripts.evaluate_retrieval --skills live    # use the real Groq JD parse (10 calls, cached)
    python -m scripts.evaluate_retrieval --skills keywords  # the no-Groq fallback
    python -m scripts.evaluate_retrieval --baseline       # the old keyword + top-10-sections pipeline
    python -m scripts.evaluate_retrieval --sweep          # try chunk sizes and weights

Metrics (averaged over the 10 job descriptions; labels: 2 strong fit, 1 partial, 0 no fit):
    Recall@5   share of strong-fit candidates that appear in the top 5
    nDCG@10    ranking quality of the top 10, using the graded labels
    MRR        1 / rank of the first strong-fit candidate
    Top-1      share of jobs whose first candidate is a strong fit
"""
import argparse
import csv
import json
import math
import re
from collections import defaultdict
from pathlib import Path

import numpy as np

from configs.settings import settings
from src.analysis.jd_cache import JDCache
from src.library.store import ResumeLibrary
from src.screening.service import ScreeningService

ROOT = Path(__file__).resolve().parent.parent
EVAL = ROOT / "eval" if (ROOT / "eval").exists() else ROOT.parent / "eval"


# ---------- data ----------
def load_labels() -> dict[str, dict[str, int]]:
    labels = defaultdict(dict)
    with open(EVAL / "labels.csv", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            labels[row["job_id"]][row["resume_file"]] = int(row["grade"])
    return labels


def load_jobs() -> dict[str, str]:
    return {p.stem: p.read_text(encoding="utf-8") for p in sorted((EVAL / "jds").glob("*.txt"))}


class OfflineJDParser:
    """Answers the job-description parse prompt from eval/jd_skills.json (no network)."""
    model = "offline-eval"

    def __init__(self, jobs: dict[str, str]):
        self.skills = json.loads((EVAL / "jd_skills.json").read_text(encoding="utf-8"))
        self.jobs = jobs

    def generate(self, prompt: str) -> str:
        for job_id, text in self.jobs.items():
            if text.strip()[:200] in prompt:
                s = self.skills[job_id]
                return json.dumps({"job_title": s["title"], "experience_required": {"min": None, "max": None},
                                   "required_skills": s["required"], "preferred_skills": s["preferred"],
                                   "education": []})
        raise ValueError("unknown job description")


class Unavailable:
    model = "none"

    def generate(self, prompt: str) -> str:
        from src.schemas.errors import LLMUnavailableError
        raise LLMUnavailableError("disabled for this evaluation")


# ---------- metrics ----------
def metrics(ranked_files: list[str], grades: dict[str, int]) -> dict[str, float]:
    strong = {f for f, g in grades.items() if g == 2}
    gains = [2 ** grades.get(f, 0) - 1 for f in ranked_files[:10]]
    ideal = sorted((2 ** g - 1 for g in grades.values()), reverse=True)[:10]
    dcg = sum(g / math.log2(i + 2) for i, g in enumerate(gains))
    idcg = sum(g / math.log2(i + 2) for i, g in enumerate(ideal))
    first = next((i for i, f in enumerate(ranked_files) if f in strong), None)
    return {
        "recall@5": len(strong & set(ranked_files[:5])) / len(strong) if strong else 1.0,
        "ndcg@10": dcg / idcg if idcg else 1.0,
        "mrr": 1 / (first + 1) if first is not None else 0.0,
        "top1": 1.0 if ranked_files and ranked_files[0] in strong else 0.0,
    }


def average(rows: list[dict]) -> dict[str, float]:
    return {k: sum(r[k] for r in rows) / len(rows) for k in rows[0]}


# ---------- rankers ----------
def rank_new(library, jobs, llm, top_n=30) -> dict[str, list[str]]:
    service = ScreeningService(library=library, llm=llm, jd_cache=JDCache())
    return {job_id: [c["file_name"] for c in service.screen(text, top_n)["candidates"]]
            for job_id, text in jobs.items()}


OLD_KEYWORDS = {"python", "sql", "aws", "azure", "gcp", "machine learning", "deep learning", "nlp", "pytorch",
                "tensorflow", "scikit-learn", "transformers", "llm", "rag", "docker", "kubernetes", "fastapi",
                "rest api", "postgresql"}
OLD_SECTION_WEIGHTS = {"technical_skills": 0.40, "experience": 0.40, "projects": 0.15,
                       "professional_summary": 0.05, "education": 0.02, "certifications": 0.10}


def rank_baseline(library, jobs) -> dict[str, list[str]]:
    """The pipeline before this change: 19-keyword query, one chunk per section, top-10 sections."""
    model = library.model
    sections = [(r.file_name, name, text) for r in library.resumes() for name, text in r.sections.items() if text]
    vectors = model.encode([t for _, _, t in sections])
    files = sorted({r.file_name for r in library.resumes()})
    out = {}
    for job_id, text in jobs.items():
        query = " ".join(sorted(k for k in OLD_KEYWORDS if k in text.lower()))
        q = model.encode([query])[0]
        dist = ((vectors - q) ** 2).sum(axis=1)
        best = defaultdict(dict)
        for i in np.argsort(dist)[:10]:
            f, sec, _ = sections[i]
            best[f][sec] = max(best[f].get(sec, 0), 1 / (1 + dist[i]))
        scores = {f: sum(s * OLD_SECTION_WEIGHTS.get(sec, 0.10) for sec, s in secs.items()) for f, secs in best.items()}
        ranked = sorted(scores, key=lambda f: -scores[f])
        out[job_id] = ranked + [f for f in files if f not in scores]     # never-retrieved resumes come last
    return out


# ---------- runs ----------
def evaluate(rankings, labels) -> tuple[dict, dict]:
    per_job = {job: metrics(ranked, labels[job]) for job, ranked in rankings.items()}
    return per_job, average(list(per_job.values()))


def print_report(name, per_job, overall):
    print(f"\n=== {name} ===")
    print(f"{'job':24} {'Recall@5':>9} {'nDCG@10':>8} {'MRR':>6} {'Top-1':>6}")
    for job, m in per_job.items():
        print(f"{job:24} {m['recall@5']:9.2f} {m['ndcg@10']:8.2f} {m['mrr']:6.2f} {m['top1']:6.0f}")
    print(f"{'MEAN':24} {overall['recall@5']:9.2f} {overall['ndcg@10']:8.2f} {overall['mrr']:6.2f} {overall['top1']:6.2f}")


def make_library(chunk_tokens=None):
    if chunk_tokens:
        settings.RESUME_CHUNK_TOKENS = chunk_tokens
    storage = ROOT / "storage" / f"eval_library_{settings.RESUME_CHUNK_TOKENS}"
    library = ResumeLibrary(directory=EVAL / "resumes", storage_dir=storage)
    library.sync()
    return library


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--skills", choices=["offline", "live", "keywords"], default="offline")
    parser.add_argument("--baseline", action="store_true")
    parser.add_argument("--sweep", action="store_true")
    parser.add_argument("--show", action="store_true", help="print the top 5 per job")
    args = parser.parse_args()

    labels, jobs = load_labels(), load_jobs()
    if args.skills == "live":
        from src.skill_engine.llm_provider import GroqProvider
        llm = GroqProvider()
    else:
        llm = OfflineJDParser(jobs) if args.skills == "offline" else Unavailable()

    library = make_library()
    if args.baseline:
        print_report("OLD pipeline (keyword query, top-10 sections)", *evaluate(rank_baseline(library, jobs), labels))

    if args.sweep:
        rows = []
        for chunk in (120, 200):
            library = make_library(chunk)
            for jd_chunk in (60, 120, 250):
                settings.JD_CHUNK_TOKENS = jd_chunk
                for w in (1.0, 0.7, 0.6, 0.5, 0.4, 0.0):
                    settings.SCREEN_SEMANTIC_WEIGHT, settings.SCREEN_SKILL_WEIGHT = w, 1 - w
                    _, overall = evaluate(rank_new(library, jobs, llm), labels)
                    rows.append((overall, chunk, jd_chunk, w))
        print(f"\n=== Sweep ({args.skills} skills) ===")
        print(f"{'resume chunk':>12} {'JD chunk':>9} {'semantic w':>11} {'Recall@5':>9} {'nDCG@10':>8} {'MRR':>6} {'Top-1':>6}")
        for o, c, j, w in sorted(rows, key=lambda r: (-r[0]["ndcg@10"], -r[0]["recall@5"])):
            print(f"{c:12} {j:9} {w:11.1f} {o['recall@5']:9.2f} {o['ndcg@10']:8.2f} {o['mrr']:6.2f} {o['top1']:6.2f}")
        return

    rankings = rank_new(library, jobs, llm)
    print_report(f"NEW ranking ({args.skills} skills, resume chunks {settings.RESUME_CHUNK_TOKENS}, "
                 f"JD chunks {settings.JD_CHUNK_TOKENS}, semantic weight {settings.SCREEN_SEMANTIC_WEIGHT})",
                 *evaluate(rankings, labels))
    if args.show:
        for job, ranked in rankings.items():
            print(f"\n{job}: " + ", ".join(f"{re.sub(r'[_-]', ' ', Path(f).stem)[:22]} ({labels[job][f]})"
                                          for f in ranked[:5]))


if __name__ == "__main__":
    main()
