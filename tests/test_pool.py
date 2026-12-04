"""Candidate pool: automatic indexing, exhaustive ranking and the /screen, /resumes endpoints."""
import json
import os

import numpy as np
import pytest
from fastapi.testclient import TestClient

import api.main as main
from src.analysis.jd_cache import JDCache
from src.analysis.semantic import SemanticScorer
from src.analysis.service import AnalysisService
from src.library.store import ResumeLibrary, guess_candidate_name, set_library
from src.rag.chunking import approx_tokens
from src.screening.service import ScreeningService
from tests.fakes_analysis import FakeGroq, fake_encode
from tests.test_analysis_units import make_pdf

FRONTEND = """Riya Menon
Frontend Engineer
TECHNICAL SKILLS
React, TypeScript, Next.js, Redux, CSS, Jest, Cypress
EXPERIENCE
Frontend Engineer | Pixelcraft | Jan 2021 - Present
Built React and TypeScript dashboards with Next.js; tested with Jest and Cypress.
Improved accessibility to WCAG 2.1 AA across the design system."""

JAVA = """Arjun Nair
Backend Engineer
TECHNICAL SKILLS
Java, Spring Boot, Hibernate, Kafka, PostgreSQL, Docker
EXPERIENCE
Backend Engineer | Ledgerline | Mar 2020 - Present
Built Java Spring Boot microservices with Kafka events and PostgreSQL storage.
Containerised services with Docker and designed REST APIs for payments."""

DATA = """Meera Thomas
Data Engineer
TECHNICAL SKILLS
Python, SQL, Apache Spark, Airflow, dbt, Snowflake
EXPERIENCE
Data Engineer | Streamwise | Jun 2019 - Present
Built Airflow pipelines in Python and Spark loading Snowflake; modelled data with dbt.
Wrote SQL for analytics dashboards used by the finance team."""

REACT_JD = ("Frontend Engineer. 3+ years building web applications with React and TypeScript. "
            "Next.js, Redux, CSS and accessibility. Testing with Jest and Cypress.")
JAVA_JD = ("Backend Java developer with Spring Boot, Hibernate, Kafka and microservices. "
           "REST APIs, PostgreSQL and Docker. 4+ years of experience.")


class FakeModel:
    def __init__(self):
        self.encoded = 0

    def encode(self, texts):
        self.encoded += len(texts)
        return fake_encode(list(texts))

    count_tokens = staticmethod(approx_tokens)


@pytest.fixture
def pool(tmp_path):
    folder = tmp_path / "resumes"
    folder.mkdir()
    for name, text in {"riya_menon.pdf": FRONTEND, "arjun_nair.pdf": JAVA, "meera_thomas.pdf": DATA}.items():
        (folder / name).write_bytes(make_pdf(text))
    model = FakeModel()
    library = ResumeLibrary(directory=folder, storage_dir=tmp_path / "storage", model=model)
    return library, model, folder, tmp_path


def jd_json(required, preferred=()):
    return {"job_title": "Engineer", "experience_required": {"min": 3}, "required_skills": list(required),
            "preferred_skills": list(preferred), "education": []}


# ---------- indexing ----------
def test_sync_indexes_only_what_changed(pool):
    library, model, folder, _ = pool
    assert library.sync() == {"added": 3, "updated": 0, "removed": 0, "errors": 0}
    first = model.encoded
    assert library.sync() == {"added": 0, "updated": 0, "removed": 0, "errors": 0}
    assert model.encoded == first                                   # nothing re-embedded

    (folder / "arjun_nair.pdf").write_bytes(make_pdf(JAVA + "\nAlso mentors junior engineers."))
    os.utime(folder / "arjun_nair.pdf", (1, 1))
    (folder / "meera_thomas.pdf").unlink()
    assert library.sync() == {"added": 0, "updated": 1, "removed": 1, "errors": 0}
    assert sorted(r.file_name for r in library.resumes()) == ["arjun_nair.pdf", "riya_menon.pdf"]


def test_bad_and_duplicate_files_are_reported_not_ranked(pool):
    library, _, folder, _ = pool
    (folder / "scan.pdf").write_bytes(make_pdf(""))
    (folder / "copy_of_riya.pdf").write_bytes((folder / "riya_menon.pdf").read_bytes())
    changes = library.sync()
    assert changes["errors"] == 1
    statuses = {r.file_name: r.status for r in library.resumes(include_errors=True)}
    assert statuses["scan.pdf"] == "error" and "duplicate" in statuses.values()
    assert len(library.resumes()) == 3


def test_index_is_saved_without_pickle_and_reloaded(pool):
    library, model, folder, tmp_path = pool
    library.sync()
    storage = tmp_path / "storage"
    json.loads((storage / "library.json").read_text())
    np.load(storage / "embeddings.npz", allow_pickle=False)          # loads with pickle disabled

    fresh_model = FakeModel()
    reloaded = ResumeLibrary(directory=folder, storage_dir=tmp_path / "storage", model=fresh_model)
    assert reloaded.sync()["added"] == 0 and fresh_model.encoded == 0
    assert len(reloaded.resumes()) == 3


def test_changed_chunk_size_reindexes(pool, monkeypatch):
    library, _, folder, tmp_path = pool
    library.sync()
    monkeypatch.setattr("src.library.store.settings.RESUME_CHUNK_TOKENS", 120)
    fresh = ResumeLibrary(directory=folder, storage_dir=tmp_path / "storage", model=FakeModel())
    assert fresh.sync()["added"] == 3


def test_candidate_names():
    assert guess_candidate_name("Riya Menon\nFrontend", "x.pdf") == "Riya Menon"
    assert guess_candidate_name("JORDAN ELLIS\nML", "x.pdf") == "Jordan Ellis"
    assert guess_candidate_name("Curriculum Vitae\n...", "sam_varghese_resume.pdf") == "Sam Varghese"


# ---------- screening ----------
def screen(library, jd, llm=None, top_n=10):
    return ScreeningService(library=library, llm=llm or FakeGroq(jd=jd_json([])), jd_cache=JDCache()).screen(jd, top_n)


def test_every_resume_is_ranked_and_order_depends_on_the_jd(pool):
    library, *_ = pool
    react = screen(library, REACT_JD, FakeGroq(jd=jd_json(["React", "TypeScript", "Next.js", "Jest"], ["GraphQL"])))
    java = screen(library, JAVA_JD, FakeGroq(jd=jd_json(["Java", "Spring Boot", "Kafka", "PostgreSQL"], ["Docker"])))
    assert react["candidates"][0]["file_name"] == "riya_menon.pdf"
    assert java["candidates"][0]["file_name"] == "arjun_nair.pdf"
    assert react["total_candidates"] == java["total_candidates"] == 3


def test_top_n_limits_candidates_not_the_ranking(pool):
    library, *_ = pool
    result = screen(library, REACT_JD, FakeGroq(jd=jd_json(["React"])), top_n=1)
    assert result["total_candidates"] == 3 and result["returned"] == 1
    assert result["candidates"][0]["rank"] == 1


def test_relevance_is_an_ordered_0_to_100_value_without_a_verdict(pool):
    library, *_ = pool
    result = screen(library, REACT_JD, FakeGroq(jd=jd_json(["React", "TypeScript"], ["GraphQL"])))
    values = [c["relevance"] for c in result["candidates"]]
    assert values == sorted(values, reverse=True) and all(0 <= v <= 100 for v in values)
    assert [c["rank"] for c in result["candidates"]] == [1, 2, 3]
    top = result["candidates"][0]
    assert top["score"] == top["relevance"] and top["score_type"] == "relevance" and "verdict" not in top
    assert top["matched_skills"] == ["react", "typescript"] and top["missing_required_skills"] == []
    assert top["missing_skills"] == ["graphql"]
    assert result["skill_source"] == "ai"


def test_evidence_comes_from_the_right_resume(pool):
    library, *_ = pool
    top = screen(library, JAVA_JD, FakeGroq(jd=jd_json(["Java", "Kafka"])))["candidates"][0]
    assert top["evidence"] and all("kafka" in e["text"].lower() or "java" in e["text"].lower()
                                   for e in top["evidence"][:1])


def test_keyword_fallback_when_ai_is_down(pool):
    library, *_ = pool
    from src.skill_engine.llm_provider import LLMProviderError

    def down(prompt):
        raise LLMProviderError("rate limit", status=429)
    llm = FakeGroq()
    llm.handler = down
    result = screen(library, REACT_JD, llm)
    assert result["skill_source"] == "keywords" and "react" in result["jd_skills"]
    assert result["candidates"][0]["file_name"] == "riya_menon.pdf"
    assert any("keywords" in w for w in result["warnings"])


def test_empty_pool(tmp_path):
    library = ResumeLibrary(directory=tmp_path / "none", storage_dir=tmp_path / "s", model=FakeModel())
    result = screen(library, REACT_JD)
    assert result["candidates"] == [] and "empty" in result["warnings"][0]


def test_job_description_without_content_is_rejected(pool):
    library, *_ = pool
    from src.schemas.errors import InvalidInputError
    with pytest.raises(InvalidInputError):
        screen(library, "!!! ??? ... --- *** ### !!! ??? ... --- *** ### !!! ??? ...")


# ---------- API ----------
@pytest.fixture
def api(pool, monkeypatch):
    library, *_ = pool
    set_library(library)
    llm = FakeGroq(jd=jd_json(["React", "TypeScript", "Next.js"]))
    monkeypatch.setattr(main, "screening_service", ScreeningService(library=library, llm=llm, jd_cache=JDCache()))
    monkeypatch.setattr(main, "analysis_service", AnalysisService(
        llm=FakeGroq(), jd_cache=JDCache(), semantic_scorer=SemanticScorer(encode=fake_encode)))
    yield TestClient(main.app), library
    set_library(None)


def test_screen_endpoint(api):
    client, _ = api
    body = client.post("/screen", json={"job_description": REACT_JD, "top_n": 2}).json()
    assert body["total_candidates"] == 3 and body["returned"] == 2
    assert body["candidates"][0]["candidate_name"] == "Riya Menon"
    assert client.post("/screen", json={"job_description": REACT_JD, "top_n": 0}).status_code == 422


def test_resume_endpoints(api):
    client, library = api
    listing = client.get("/resumes").json()
    assert listing["total"] == 3
    rid = listing["resumes"][0]["resume_id"]
    assert client.get(f"/resumes/{rid}").json()["section_text"]

    pdf = make_pdf(DATA.replace("Meera Thomas", "Nisha Paul").replace("Streamwise", "Quanta"))
    first = client.post("/resumes", files={"file": ("Nisha Paul CV.pdf", pdf, "application/pdf")}).json()
    again = client.post("/resumes", files={"file": ("copy.pdf", pdf, "application/pdf")}).json()
    assert first["already_in_pool"] is False and again["already_in_pool"] is True
    assert client.get("/resumes").json()["total"] == 4

    bad = client.post("/resumes", files={"file": ("scan.pdf", make_pdf(""), "application/pdf")})
    assert bad.status_code == 422 and bad.json()["error_code"] == "SCANNED_PDF"

    new_id = first["resume"]["resume_id"]
    assert client.delete(f"/resumes/{new_id}").status_code == 200
    assert client.get("/resumes").json()["total"] == 3
    assert client.delete(f"/resumes/{new_id}").status_code == 404


def test_analyze_by_pool_resume_id(api):
    client, library = api
    library.sync()
    rid = library.resumes()[0].resume_id
    response = client.post("/analyze", json={"resume_id": rid, "job_description": REACT_JD})
    assert response.status_code == 200, response.text
    assert 0 <= response.json()["final_score"] <= 100
    missing = client.post("/analyze", json={"resume_id": "nope", "job_description": REACT_JD})
    assert missing.status_code == 404 and missing.json()["error_code"] == "NOT_FOUND"
    assert client.post("/analyze", json={"job_description": REACT_JD}).status_code == 422
