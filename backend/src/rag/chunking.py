"""Split text into chunks that fit the embedding model.

all-MiniLM-L6-v2 reads at most 256 tokens; anything after that is ignored when the text is
embedded. Sections are therefore split at line breaks (bullets, roles) into chunks of at most
MAX_CHUNK_TOKENS tokens, counted with the model's own tokenizer, with a one-line overlap so a
sentence at a boundary appears in both neighbours.
"""
import re

from src.rag.schemas import Chunk

MAX_CHUNK_TOKENS = 200
OVERLAP_LINES = 1


def approx_tokens(text: str) -> int:
    """Fallback when no tokenizer is available: WordPiece averages ~1.3 tokens per word."""
    return int(len(text.split()) * 1.3) + 1


def _pieces(text: str, count_tokens, max_tokens: int) -> list[str]:
    """Lines, with any single line that is too long split into sentences, then words."""
    pieces = []
    for line in (l.strip() for l in text.splitlines()):
        if not line:
            continue
        if count_tokens(line) <= max_tokens:
            pieces.append(line)
            continue
        for sentence in re.split(r"(?<=[.!?;])\s+", line):
            if count_tokens(sentence) <= max_tokens:
                pieces.append(sentence)
                continue
            current = []
            for word in sentence.split():
                if current and count_tokens(" ".join(current + [word])) > max_tokens:
                    pieces.append(" ".join(current))
                    current = []
                current.append(word)
            if current:
                pieces.append(" ".join(current))
    return pieces


def split_text(text: str, count_tokens=approx_tokens, max_tokens: int = MAX_CHUNK_TOKENS,
               overlap_lines: int = OVERLAP_LINES) -> list[str]:
    """Pack consecutive lines into chunks of at most max_tokens tokens."""
    chunks, current = [], []
    for piece in _pieces(text or "", count_tokens, max_tokens):
        candidate = current + [piece]
        if current and count_tokens("\n".join(candidate)) > max_tokens:
            chunks.append("\n".join(current))
            current = (current[-overlap_lines:] if overlap_lines else []) + [piece]
            if count_tokens("\n".join(current)) > max_tokens:   # the overlap does not fit
                current = [piece]
        else:
            current = candidate
    if current:
        chunks.append("\n".join(current))
    return chunks


def chunk_resume_sections(sections: dict, source_file: str, resume_id: str = "",
                          count_tokens=approx_tokens, max_tokens: int = MAX_CHUNK_TOKENS) -> list[Chunk]:
    chunks = []
    for section, content in sections.items():
        for index, text in enumerate(split_text(content, count_tokens, max_tokens)):
            chunks.append(Chunk(chunk_id=len(chunks), text=text, section=section,
                                source_file=source_file, chunk_index=index, resume_id=resume_id))
    return chunks
