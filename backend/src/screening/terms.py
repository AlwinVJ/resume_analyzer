"""Finding job-description skills in resume text.

Skills come from the Groq job-description parse (cached). Each skill is searched with its
known aliases (aws <-> amazon web services, k8s <-> kubernetes) as a whole word, so "java"
does not match "javascript" and "react" does not match "reactive". Very short skills
("go", "r", "c") are only matched in a skills section, where they cannot be ordinary words.

If the AI parse is unavailable, keywords_from_jd() picks the job description's own
distinctive words instead.
"""
import math
import re
from collections import Counter

from src.skill_engine.normalizer import ALIASES, normalize_skill

_VARIANTS: dict[str, set[str]] = {}
for _alias, _canonical in ALIASES.items():
    _VARIANTS.setdefault(_canonical, {_canonical}).add(_alias)

SHORT_SKILL_CHARS = 2


def variants(skill: str) -> set[str]:
    canonical = normalize_skill(skill)
    return {canonical, skill.lower().strip()} | _VARIANTS.get(canonical, set())


def _pattern(term: str) -> re.Pattern:
    return re.compile(r"(?<![a-z0-9+#])" + re.escape(term) + r"(?![a-z0-9+#])")


def normalise_text(text: str) -> str:
    return " ".join((text or "").lower().replace("’", "'").split())


def has_skill(skill: str, text_norm: str, skills_text_norm: str = "") -> bool:
    for term in variants(skill):
        if not term:
            continue
        haystack = skills_text_norm if len(term) <= SHORT_SKILL_CHARS else text_norm
        if haystack and _pattern(term).search(haystack):
            return True
    return False


STOPWORDS = set("""
a about above after again all also am an and any are as at be because been before being below between both
but by can could did do does doing down during each few for from further had has have having he her here
hers him his how i if in into is it its itself just me more most my no nor not now of off on once only or
other our ours out over own same she should so some such than that the their theirs them then there these
they this those through to too under until up very was we were what when where which while who whom why
will with you your yours etc e.g i.e via per within across using use used plus including include
experience experienced years year strong good great excellent solid proven ability able skills skill
knowledge understanding familiarity familiar working work works team teams role responsibilities
responsible requirements required preferred nice must should will plus bonus candidate candidates
looking join company environment based related field degree bachelor bachelors master masters
minimum least etc day days new build building develop developing development design designing
""".split())

_TOKEN = re.compile(r"[a-z][a-z0-9+#.]*[a-z0-9+#]|\.net|c\+\+|c#|[a-z]")


def tokens(text: str) -> list[str]:
    return [t.rstrip(".") for t in _TOKEN.findall((text or "").lower())]


def keywords_from_jd(jd_text: str, resume_texts: list[str], limit: int = 15) -> list[str]:
    """Distinctive JD words that some (not all) resumes contain, most frequent in the JD first."""
    jd_counts = Counter(t for t in tokens(jd_text) if t not in STOPWORDS and (len(t) > 2 or t in {"c#", "go"}))
    docs = [set(tokens(t)) for t in resume_texts]
    n = len(docs)
    scored = []
    for term, tf in jd_counts.items():
        df = sum(term in d for d in docs)
        if df == 0 or (n > 1 and df == n):
            continue
        scored.append((tf * math.log(1 + n / df), term))
    return [term for _, term in sorted(scored, reverse=True)[:limit]]
