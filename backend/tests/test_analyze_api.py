"""POST /analyze end to end with real PDFs, a fake LLM and a fake embedder."""
import io
import json
import urllib.error
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

import api.main as main
from configs.settings import settings
from src.analysis.dates import merged_months, parse_month
from src.analysis.jd_cache import JDCache
from src.analysis.semantic import SemanticScorer
from src.analysis.service import AnalysisService
from src.skill_engine import llm_provider
from src.skill_engine.llm_provider import LLMProviderError
from tests.fakes_analysis import FACTS_JSON, JD_TEXT, FakeGroq, fake_encode
from tests.test_analysis_units import LONG, make_pdf

BACKEND_ROOT = Path(__file__).resolve().parent.parent
ALEX = BACKEND_ROOT / "data" / "resumes" / "Alex_Mercer_ML_Backend_Resume.pdf"


@pytest.fixture
def llm(monkeypatch):
    fake = FakeGroq()
    service = AnalysisService(llm=fake, jd_cache=JDCache(), semantic_scorer=SemanticScorer(encode=fake_encode))
    monkeypatch.setattr(main, "analysis_service", service)
    return fake


client = TestClient(main.app)


def post(path=ALEX, jd=JD_TEXT, name=None, data=None):
    content = data if data is not None else path.read_bytes()
    return client.post("/analyze", files={"file": (name or path.name, content, "application/pdf")},
                       data={"job_description": jd})


def test_analyze_alex_full_result(llm):
    response = post()
    assert response.status_code == 200, response.text
    r = response.json()

    # identity
    assert r["candidate_name"] == "Alex Mercer" and r["file_name"] == ALEX.name
    assert r["job_title"] == "Machine Learning Engineer"

    # skills: python, django, sql (listed), docker (listed), aws/tensorflow (preferred); kubernetes missing
    gap = r["skill_gap"]
    assert "kubernetes" in [m["skill"] for m in gap["missing_skills"]]
    assert gap["missing_skills"][0]["type"] == "required"
    assert "amazon web services" in gap["matched_skills"]
    assert 0 < gap["weighted_overlap"] <= 1

    # experience: Jan 2024 - present, relevant, 3+ years required
    months = merged_months([(parse_month("2024-01"), parse_month("present"))])
    exp = r["experience"]
    assert exp["total_months"] == months and exp["relevant_months"] == months
    assert exp["internship_months"] == 0 and exp["required_min_years"] == 3
    expected = "High" if months / 36 >= 0.75 else "Medium" if months / 36 >= 0.5 else "Low"
    assert exp["compatibility"] == expected
    assert r["experience_years"] == round(months / 12, 1)

    # education
    edu = r["education"]
    assert edu["qualifications"][0]["degree_raw"] == "B.S. in Computer Science"
    assert edu["qualifications"][0]["degree_level"] == "bachelor"
    assert edu["compatibility"] == "Meets"

    # score: points per feature never exceed the maxima and add up to the total
    assert r["breakdown_max"] == {"skill_overlap": 35.0, "semantic_similarity": 25.0,
                                  "experience_match": 30.0, "education_match": 10.0}
    for key, value in r["breakdown"].items():
        assert 0 <= value <= r["breakdown_max"][key]
    assert r["final_score"] == round(sum(r["breakdown"].values()))   # whole number
    assert isinstance(r["final_score"], (int, float)) and float(r["final_score"]).is_integer()
    assert r["verdict"] in ("Strong Match", "Moderate Match", "Weak Match")
    assert len(r["insights"]) == 4

    # evidence only contains quotes that really appear in the resume
    quotes = [e["quote"] for e in r["evidence"]]
    assert quotes and all("invented" not in q for q in quotes)
    assert any("kubernetes" in rec.lower() for rec in r["recommendations"])
    assert any("could not be found" in w for w in r["warnings"])    # the invented NASA role


def test_bulk_reuses_the_parsed_job_description(llm):
    for _ in range(3):
        assert post().status_code == 200
    assert llm.calls["jd"] == 1 and llm.calls["facts"] == 3


def test_injected_client_overrides_all_four_configured_models(llm, monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_JD_MODEL", "jd-model")
    monkeypatch.setattr(settings, "GEMINI_RESUME_SKILLS_MODEL", "skills-model")
    monkeypatch.setattr(settings, "GEMINI_UNMATCHED_SKILL_MODEL", "verification-model")
    monkeypatch.setattr(settings, "GEMINI_CANDIDATE_PROFILE_MODEL", "profile-model")

    def unexpected_provider(**kwargs):
        pytest.fail("The injected client should handle every stage")

    monkeypatch.setattr(llm_provider, "GeminiProvider", unexpected_provider)
    response = post()
    assert response.status_code == 200, response.text
    assert llm.calls == {"jd": 1, "skills": 1, "verify": 1, "facts": 1}


def candidate_pdf(name, skill):
    experience = "\n".join(f"Built service {i} using {skill} for production workloads." for i in range(8))
    return make_pdf(f"{name}\nExperience\n{experience}")


def candidate_answer(fake, prompt):
    if "<job_description>" in prompt or "unmatched skills" in prompt:
        return fake._answer(prompt)
    if "<resume>" in prompt:
        name = next(name for name in ("Morgan Lee", "Dana Park") if name in prompt)
        return json.dumps({"candidate_name": name, "roles": [], "qualifications": []})
    resume_text = prompt.split("Resume Text:", 1)[1]
    skill = next(skill for skill in ("Python", "Docker") if f"using {skill}" in resume_text)
    return json.dumps({"skills": [{"name": skill, "source_section": "experience",
                                   "evidence": f"Built service 0 using {skill} for production workloads."}]})


def test_bulk_keeps_candidate_profiles_and_skills_separate(llm):
    llm.handler = lambda prompt: candidate_answer(llm, prompt)
    for filename, name, skill, other in [
        ("first.pdf", "Morgan Lee", "Python", "Docker"),
        ("second.pdf", "Dana Park", "Docker", "Python"),
    ]:
        response = post(name=filename, data=candidate_pdf(name, skill))
        assert response.status_code == 200, response.text
        result = response.json()
        assert (result["file_name"], result["candidate_name"]) == (filename, name)
        assert result["skill_gap"]["matched_skills"] == [skill.lower()]
        assert other.lower() in [item["skill"] for item in result["skill_gap"]["missing_skills"]]
    assert llm.calls["jd"] == 1


@pytest.fixture
def gemini_service(monkeypatch):
    service = AnalysisService(jd_cache=JDCache(), semantic_scorer=SemanticScorer(encode=fake_encode))
    monkeypatch.setattr(main, "analysis_service", service)


@pytest.mark.parametrize("key", [None, "", "   ", " your_gemini_api_key_here "])
def test_missing_gemini_key_rejects_parent_env(gemini_service, monkeypatch, tmp_path, caplog, key):
    backend = tmp_path / "backend"
    backend.mkdir()
    (tmp_path / ".env").write_text("GEMINI_API_KEY=mock-benchmark-key\n")
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(llm_provider, "PROJECT_ROOT", backend, raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", SecretStr(key) if key is not None else None)

    def unexpected_request(*args, **kwargs):
        pytest.fail("Missing credentials must stop the request before network access")

    monkeypatch.setattr(llm_provider.urllib.request, "urlopen", unexpected_request)
    response = post()
    assert response.status_code == 503
    assert response.json() == {
        "detail": "Resume analysis is unavailable because Gemini credentials are missing.",
        "error_code": "LLM_UNAVAILABLE",
    }
    assert "GEMINI_API_KEY" in caplog.text
    assert "mock-benchmark-key" not in caplog.text


@pytest.mark.parametrize("failure", ["http", "network"])
def test_gemini_errors_keep_key_private(gemini_service, monkeypatch, caplog, failure):
    key = "fake-secret-for-redaction-test"
    monkeypatch.setattr(settings, "GEMINI_API_KEY", SecretStr(key))
    monkeypatch.setattr(settings, "LLM_MAX_RETRIES", 0)

    def reject(req, timeout):
        assert key not in req.full_url
        assert req.unredirected_hdrs["X-goog-api-key"] == key
        if failure == "http":
            raise urllib.error.HTTPError(req.full_url, 403, key, {}, io.BytesIO(key.encode()))
        raise urllib.error.URLError(key)

    monkeypatch.setattr(llm_provider.urllib.request, "urlopen", reject)
    response = post()
    assert response.status_code == 503
    assert response.json()["error_code"] == "LLM_UNAVAILABLE"
    assert key not in response.text
    assert key not in caplog.text


def test_analyze_routes_each_stage_to_its_configured_model(gemini_service, monkeypatch):
    fake = FakeGroq()
    jd_model = "test-gemini-jd-model"
    resume_skills_model = "gemini-3.1-flash-lite"
    verification_model = "gemini-3.5-flash-lite"
    gemini_url = "https://generativelanguage.googleapis.com/v1beta/models"
    profile_model = "test-gemini-profile-model"
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.setattr(settings, "GROQ_API_KEY", None)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", SecretStr("test-gemini-key"))
    monkeypatch.setattr(settings, "GEMINI_JD_MODEL", jd_model)
    monkeypatch.setattr(settings, "GEMINI_RESUME_SKILLS_MODEL", resume_skills_model)
    monkeypatch.setattr(settings, "GEMINI_UNMATCHED_SKILL_MODEL", verification_model)
    monkeypatch.setattr(settings, "GEMINI_CANDIDATE_PROFILE_MODEL", profile_model)

    def fake_post_json(url, payload, headers, **kwargs):
        gemini_prompts = {
            f"{gemini_url}/{jd_model}:generateContent": "Extract information from the job description",
            f"{gemini_url}/{resume_skills_model}:generateContent": "Extract technical and professional skills",
            f"{gemini_url}/{verification_model}:generateContent": "Check if the candidate's resume text",
            f"{gemini_url}/{profile_model}:generateContent": "Read the resume inside the <resume> tags",
        }
        assert url in gemini_prompts
        assert headers == {"x-goog-api-key": "test-gemini-key"}
        assert payload["generationConfig"]["responseMimeType"] == "application/json"
        assert payload["generationConfig"]["thinkingConfig"] == {"thinkingLevel": "LOW"}
        prompt = payload["contents"][0]["parts"][0]["text"]
        assert prompt.startswith(gemini_prompts[url])
        return {"candidates": [{"content": {"parts": [{"text": fake.generate(prompt)}]}}]}

    monkeypatch.setattr(llm_provider, "_post_json", fake_post_json)
    for _ in range(2):
        response = post()
        assert response.status_code == 200, response.text
    assert fake.calls == {"jd": 1, "skills": 2, "verify": 2, "facts": 2}


def test_all_sample_resumes_analyse(llm):
    for pdf in sorted((BACKEND_ROOT / "data" / "resumes").glob("*_Resume.pdf")):
        response = post(pdf)
        assert response.status_code == 200, (pdf.name, response.text)
        assert 0 <= response.json()["final_score"] <= 100


def test_resume_without_dates_or_degree(llm, monkeypatch):
    llm.facts = {"candidate_name": None, "roles": [{"title": "Line 1", "start": None, "end": None}], "qualifications": []}
    r = post(data=make_pdf(LONG), name="taylor.pdf").json()
    assert r["experience"]["total_months"] is None and r["experience"]["compatibility"] is None
    assert r["education"]["qualifications"] == [] and r["education"]["compatibility"] is None
    assert r["breakdown"]["experience_match"] == 0 and r["breakdown"]["education_match"] == 0
    assert "could not be measured" in " ".join(r["insights"]).lower()
    assert r["candidate_name"] == "Taylor"                           # from the file name


@pytest.mark.parametrize("kwargs,status,code", [
    ({"jd": "too short"}, 422, "INVALID_INPUT"),
    ({"data": b"not a pdf", "name": "cv.docx"}, 415, "UNSUPPORTED_FILE"),
    ({"data": b"%PDF-1.4 broken", "name": "cv.pdf"}, 422, "CORRUPT_PDF"),
    ({"data": make_pdf(""), "name": "scan.pdf"}, 422, "SCANNED_PDF"),
])
def test_input_errors_are_readable(llm, kwargs, status, code):
    response = post(**kwargs)
    assert response.status_code == status
    body = response.json()
    assert body["error_code"] == code and isinstance(body["detail"], str) and body["detail"]


def test_missing_file_is_a_readable_422(llm):
    response = client.post("/analyze", data={"job_description": JD_TEXT})
    assert response.status_code == 422 and "PDF" in response.json()["detail"]


@pytest.mark.parametrize("stage, answer", [
    ("Extract technical", "bad json"),
    ("Extract technical", '{"skills":[{"name":"Python"},{}]}'),
    ("Extract technical", '{"skills":null}'),
    ("unmatched skills", "bad json"),
    ("unmatched skills", '{"verifications":[]}'),
    ("unmatched skills", '{"verifications":[{"skill":"kubernetes","status":"unknown"}]}'),
    ("unmatched skills", '{"verifications":[{"skill":"kubernetes","status":"missing"},'
                         '{"skill":"kubernetes","status":"matched"}]}'),
])
def test_invalid_skill_output_never_produces_a_score(llm, stage, answer):
    llm.handler = lambda prompt: answer if stage in prompt else llm._answer(prompt)
    response = post()
    assert response.status_code == 502
    assert response.json()["error_code"] == "LLM_OUTPUT_INVALID"
    assert "final_score" not in response.json()


def test_all_gemini_stages_share_one_deadline(gemini_service, monkeypatch):
    deadlines = {}
    fake = FakeGroq()

    def generate(provider, prompt):
        deadlines[provider.task] = provider.deadline
        return fake.generate(prompt)

    monkeypatch.setattr(llm_provider.GeminiProvider, "generate", generate)
    response = post()
    assert response.status_code == 200, response.text
    assert set(deadlines) == {"jd", "resume_skills", "verification", "profile"}
    assert deadlines["jd"] is not None
    assert len(set(deadlines.values())) == 1


def test_bulk_recovers_after_one_candidate_outage(gemini_service, monkeypatch):
    fake = FakeGroq()
    deadlines = []

    def generate(provider, prompt):
        if provider.task == "profile":
            deadlines.append(provider.deadline)
            if "Casey Reed" in prompt:
                raise LLMProviderError("Gemini temporarily unavailable", status=503)
        return candidate_answer(fake, prompt)

    monkeypatch.setattr(llm_provider.GeminiProvider, "generate", generate)
    first = post(name="first.pdf", data=candidate_pdf("Morgan Lee", "Python"))
    failed = post(name="second.pdf", data=candidate_pdf("Casey Reed", "Python"))
    last = post(name="third.pdf", data=candidate_pdf("Dana Park", "Docker"))

    assert [first.status_code, failed.status_code, last.status_code] == [200, 503, 200]
    assert first.json()["candidate_name"] == "Morgan Lee"
    assert failed.json()["error_code"] == "LLM_UNAVAILABLE"
    assert last.json()["candidate_name"] == "Dana Park"
    assert last.json()["file_name"] == "third.pdf"
    assert last.json()["skill_gap"]["matched_skills"] == ["docker"]
    assert fake.calls["jd"] == 1
    assert len(deadlines) == 3
    assert deadlines[0] < deadlines[1] < deadlines[2]


def test_expired_analysis_never_calls_gemini(gemini_service, monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", SecretStr("offline-key"))
    monkeypatch.setattr(settings, "ANALYSIS_LLM_BUDGET_S", 0)
    monkeypatch.setattr(llm_provider, "_post_json", lambda *a, **kw: pytest.fail("Expired request"))
    response = post()
    assert response.status_code == 503
    assert response.json()["error_code"] == "LLM_UNAVAILABLE"


def test_llm_outage_is_a_503_with_cors(llm):
    def down(prompt):
        raise LLMProviderError("The AI service rate limit was reached.", status=429, retry_after=5, retryable=True)
    llm.handler = down
    response = client.post("/analyze", files={"file": (ALEX.name, ALEX.read_bytes(), "application/pdf")},
                           data={"job_description": JD_TEXT}, headers={"Origin": "http://localhost:3000"})
    assert response.status_code == 503
    assert response.json()["error_code"] == "LLM_UNAVAILABLE"
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_unexpected_errors_become_500_json_with_cors(llm, monkeypatch):
    monkeypatch.setattr(main.analysis_service, "analyze", lambda *a, **k: 1 / 0)
    response = client.post("/analyze", files={"file": (ALEX.name, ALEX.read_bytes(), "application/pdf")},
                           data={"job_description": JD_TEXT}, headers={"Origin": "http://localhost:3000"})
    assert response.status_code == 500 and response.json()["error_code"] == "INTERNAL_ERROR"
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_analyze_same_resume_different_jds_keep_distinct_job_associations(llm):
    frontend_jd_text = (
        "Frontend Engineer\n"
        "We need 2+ years building React and TypeScript applications.\n"
        "Required: React, TypeScript, CSS.\n"
        "Education: Bachelor's in Computer Science."
    )
    frontend_jd_json = {
        "job_title": "Frontend Engineer",
        "experience_required": {"min": 2, "max": None},
        "required_skills": ["React", "TypeScript", "CSS"],
        "preferred_skills": [],
        "education": ["Bachelor's in Computer Science"],
    }

    base_answer = llm._answer

    def routed_answer(prompt: str) -> str:
        if "<job_description>" in prompt and "Frontend Engineer" in prompt:
            llm.calls["jd"] += 1
            import json
            return json.dumps(frontend_jd_json)
        return base_answer(prompt)

    llm.handler = routed_answer

    res_frontend = post(path=ALEX, jd=frontend_jd_text)
    assert res_frontend.status_code == 200, res_frontend.text
    frontend_body = res_frontend.json()
    assert frontend_body["job_title"] == "Frontend Engineer"
    assert frontend_body["candidate_name"] == "Alex Mercer"
    assert "react" in [s["skill"] for s in frontend_body["skill_gap"]["missing_skills"]]

    res_ml = post(path=ALEX, jd=JD_TEXT)
    assert res_ml.status_code == 200, res_ml.text
    ml_body = res_ml.json()
    assert ml_body["job_title"] == "Machine Learning Engineer"
    assert ml_body["candidate_name"] == "Alex Mercer"
    assert "python" in ml_body["skill_gap"]["matched_skills"]
    assert ml_body["final_score"] != frontend_body["final_score"]
