"""Render the evaluation set: eval/resumes/*.pdf, eval/jds/*.txt, eval/labels.csv, eval/jd_skills.json.

    python -m eval.build_eval_set

Needs only PyMuPDF (already a project dependency). Re-run after editing dataset_*.py.
"""
import csv
import html
import json
from pathlib import Path

import fitz

from eval.dataset_jobs import JOBS
from eval.dataset_resumes import R

ROOT = Path(__file__).resolve().parent

# Three layouts with different section names, as real resumes have.
TEMPLATES = [
    dict(css="h1{font-size:20px;margin:0} .head{font-size:11px;color:#444} h2{font-size:12px;margin:12px 0 4px 0;"
             "border-bottom:1px solid #999} body{font-family:sans-serif;font-size:10px} li{margin:1px 0}",
         names=dict(summary="PROFESSIONAL SUMMARY", skills="TECHNICAL SKILLS", experience="EXPERIENCE",
                    projects="PROJECTS", education="EDUCATION", certs="CERTIFICATIONS"),
         role=lambda e: f"<p><b>{e['title']}</b> | {e['company']}, {e['where']}<br/>{e['dates']}</p>"),
    dict(css="h1{font-size:18px;margin:0} .head{font-size:10px} h2{font-size:11px;margin:10px 0 3px 0;color:#1d4e89}"
             " body{font-family:serif;font-size:10px}",
         names=dict(summary="Summary", skills="Skills", experience="Work Experience", projects="Projects",
                    education="Education", certs="Certifications"),
         role=lambda e: f"<p><b>{e['title']}</b>, {e['company']} ({e['where']}) — {e['dates']}</p>"),
    dict(css="h1{font-size:22px;margin:0;color:#333} .head{font-size:11px;color:#666} h2{font-size:11px;"
             "margin:12px 0 4px 0;letter-spacing:1px} body{font-family:sans-serif;font-size:9.5px}",
         names=dict(summary="Profile", skills="Core Competencies", experience="Professional Experience",
                    projects="Key Projects", education="Academic Background", certs="Licenses & Certifications"),
         role=lambda e: f"<p>{e['dates']}<br/><b>{e['company']}</b> — {e['title']}, {e['where']}</p>"),
]


def esc(text: str) -> str:
    return html.escape(text, quote=False)


def resume_html(r: dict) -> tuple[str, str]:
    t = TEMPLATES[r["template"]]
    n = t["names"]
    parts = [f"<h1>{esc(r['name'])}</h1>", f"<p class='head'>{esc(r['headline'])}<br/>{esc(r['contact'])}</p>",
             f"<h2>{n['summary']}</h2><p>{esc(r['summary'])}</p>",
             f"<h2>{n['skills']}</h2>" + "".join(f"<p>{esc(s)}</p>" for s in r["skills"]),
             f"<h2>{n['experience']}</h2>"]
    for e in r["experience"]:
        parts.append(t["role"]({k: esc(v) if isinstance(v, str) else v for k, v in e.items()}))
        parts.append("<ul>" + "".join(f"<li>{esc(b)}</li>" for b in e["bullets"]) + "</ul>")
    if r.get("projects"):
        parts.append(f"<h2>{n['projects']}</h2><ul>" + "".join(f"<li>{esc(p)}</li>" for p in r["projects"]) + "</ul>")
    parts.append(f"<h2>{n['education']}</h2>" + "".join(f"<p>{esc(e)}</p>" for e in r["education"]))
    if r.get("certs"):
        parts.append(f"<h2>{n['certs']}</h2>" + "".join(f"<p>{esc(c)}</p>" for c in r["certs"]))
    return "".join(parts), t["css"]


def write_pdf(path: Path, body: str, css: str) -> int:
    story = fitz.Story(html=body, user_css=css)
    writer = fitz.DocumentWriter(str(path))
    page_rect = fitz.paper_rect("a4")
    where = page_rect + (50, 45, -50, -45)
    more, pages = 1, 0
    while more:
        device = writer.begin_page(page_rect)
        more, _ = story.place(where)
        story.draw(device)
        writer.end_page()
        pages += 1
    writer.close()
    return pages


def main() -> None:
    (ROOT / "resumes").mkdir(exist_ok=True)
    (ROOT / "jds").mkdir(exist_ok=True)
    keys = [r["key"] for r in R]
    assert len(keys) == len(set(keys)) == 30, "expected 30 unique resumes"

    for r in R:
        body, css = resume_html(r)
        pages = write_pdf(ROOT / "resumes" / r["file"], body, css)
        print(f"{r['file']:45} {pages} page(s)")

    for job_id, job in JOBS.items():
        (ROOT / "jds" / f"{job_id}.txt").write_text(job["text"].strip() + "\n", encoding="utf-8")
        unknown = set(job["labels"]) - set(keys)
        assert not unknown, f"{job_id}: unknown resume keys {unknown}"

    with open(ROOT / "labels.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["job_id", "resume_file", "grade"])
        for job_id, job in JOBS.items():
            for r in R:
                writer.writerow([job_id, r["file"], job["labels"].get(r["key"], 0)])

    skills = {job_id: job["skills"] | {"title": job["title"]} for job_id, job in JOBS.items()}
    (ROOT / "jd_skills.json").write_text(json.dumps(skills, indent=2), encoding="utf-8")
    print(f"\n{len(R)} resumes, {len(JOBS)} job descriptions, {len(R) * len(JOBS)} labels")


if __name__ == "__main__":
    main()
