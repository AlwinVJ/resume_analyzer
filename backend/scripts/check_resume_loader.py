from pathlib import Path

from src.parsers.resume_loader import (
    ResumeLoader
)

resumes = ResumeLoader.load_resumes(str(Path(__file__).resolve().parent.parent / "data" / "resumes"))

print()

for resume in resumes:

    print(
        f"Resume: "
        f"{resume['file_name']}"
    )

    print(
        f"Sections: "
        f"{list(resume['sections'].keys())}"
    )

    print()