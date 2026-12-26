import json
from src.skill_engine.normalizer import normalize_skill, normalize_skills
from src.skill_engine.prompts import build_verification_prompt
from src.skill_engine.llm_provider import strip_markdown
from src.schemas.errors import LLMOutputInvalidError


# Compare resume skills directly with JD requirements
def match_exact(resume_skills: list, jd_skills: list) -> dict:
    resume_set = {normalize_skill(s) for s in resume_skills if s}
    matched = []
    unmatched = []
    seen = set()

    for jd_skill in jd_skills:
        norm = normalize_skill(jd_skill)
        if not norm or norm in seen:
            continue
        seen.add(norm)

        if norm in resume_set:
            matched.append(norm)
        else:
            unmatched.append(norm)

    return {
        "matched_skills": matched,
        "unmatched_requirements": unmatched,
    }


# Check if unmatched skills are mentioned in resume experience text
def verify_unmatched(unmatched_requirements: list, resume_context: str, llm_client) -> dict:
    norm_requirements = normalize_skills(unmatched_requirements)

    if not norm_requirements or not resume_context or not resume_context.strip() or llm_client is None:
        return {
            "verified_matched": [],
            "verified_missing": norm_requirements,
            "verified_uncertain": [],
        }

    prompt = build_verification_prompt(norm_requirements, resume_context)
    raw = llm_client.generate(prompt)
    try:
        data = json.loads(strip_markdown(raw))
        items = data.get("verifications") if isinstance(data, dict) else data
        if not isinstance(items, list):
            raise ValueError("Expected a verification list")

        evaluated = {}
        for item in items:
            if not isinstance(item, dict):
                raise ValueError("Invalid verification entry")
            skill = normalize_skill(item.get("skill"))
            status = str(item.get("status")).strip().lower()
            if skill in evaluated or status not in ("matched", "missing", "uncertain"):
                raise ValueError("Duplicate skill or invalid status")
            evaluated[skill] = status
        if evaluated.keys() != set(norm_requirements):
            raise ValueError("Verification did not cover the requested skills")
    except (ValueError, TypeError) as exc:
        raise LLMOutputInvalidError("The AI service returned invalid skill verifications.") from exc

    verified_matched = [s for s in norm_requirements if evaluated[s] == "matched"]
    verified_missing = [s for s in norm_requirements if evaluated[s] == "missing"]
    verified_uncertain = [s for s in norm_requirements if evaluated[s] == "uncertain"]

    return {
        "verified_matched": verified_matched,
        "verified_missing": verified_missing,
        "verified_uncertain": verified_uncertain,
    }

