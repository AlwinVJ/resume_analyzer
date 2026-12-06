"""Rank the candidate pool (data/resumes) for a sample job description.

    python -m scripts.check_screening_service
"""
from src.screening.service import ScreeningService

JOB_DESCRIPTION = """
Frontend Engineer. 3+ years building web applications with React and TypeScript.
Experience with Next.js, state management (Redux), CSS and accessibility (WCAG).
Testing with Jest and Cypress. Nice to have: GraphQL, Storybook.
"""

result = ScreeningService().screen(JOB_DESCRIPTION, top_n=10)
print(f"skills ({result['skill_source']}): {result['jd_skills']}")
for w in result["warnings"]:
    print("warning:", w)
for c in result["candidates"]:
    print(f"{c['rank']:>2}. {c['candidate_name']:28} relevance {c['relevance']:>3}  "
          f"semantic {c['semantic_similarity']:.2f}  skills {c['skill_coverage']:.2f}  missing {c['missing_skills'][:4]}")
