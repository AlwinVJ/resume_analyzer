from dataclasses import dataclass


@dataclass
class Chunk:
    chunk_id: int
    text: str
    section: str
    source_file: str
    chunk_index: int = 0     # position of this chunk within its section (0, 1, 2 ...)
    resume_id: str = ""      # stable id of the resume (content hash) the chunk belongs to

    @property
    def key(self) -> str:
        """Stable identity: two resumes with identical text still have different keys."""
        return f"{self.resume_id or self.source_file}:{self.section}:{self.chunk_index}"
