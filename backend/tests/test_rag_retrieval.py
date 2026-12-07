"""Chunking, dense retrieval guards, hybrid fusion and context provenance (src/rag/)."""
import numpy as np
import pytest

from src.rag.bm25_retrieval import BM25Retriever, tokenize
from src.rag.chunking import approx_tokens, chunk_resume_sections, split_text
from src.rag.context_builder import ContextBuilder
from src.rag.hybrid_retriever import HybridRetriever
from src.rag.retrieval import Retriever
from src.rag.schemas import Chunk


def words(n, prefix="w"):
    return " ".join(f"{prefix}{i}" for i in range(n))


# ---------- chunking ----------
def test_long_section_is_split_and_its_end_is_kept():
    lines = [f"Built service {i} with Python and SQL for the payments team." for i in range(60)]
    lines.append("Led the Kubernetes migration of every service.")
    chunks = split_text("\n".join(lines), approx_tokens, max_tokens=200)
    assert len(chunks) > 1
    assert all(approx_tokens(c) <= 200 for c in chunks)
    assert "Kubernetes migration" in chunks[-1]                 # evidence at the end survives


def test_chunks_overlap_by_one_line():
    lines = [f"line {i} " + words(20) for i in range(20)]
    chunks = split_text("\n".join(lines), approx_tokens, max_tokens=80)
    for a, b in zip(chunks, chunks[1:]):
        assert a.splitlines()[-1] == b.splitlines()[0]


def test_one_very_long_line_is_split_by_words():
    chunks = split_text(words(1000), approx_tokens, max_tokens=100)
    assert len(chunks) > 5 and all(approx_tokens(c) <= 100 for c in chunks)
    assert " ".join(chunks).split()[-1] == "w999"


def test_chunks_carry_section_position_and_resume():
    chunks = chunk_resume_sections({"experience": "\n".join(words(60, f"l{i}_") for i in range(8))},
                                   "a.pdf", resume_id="abc", max_tokens=100)
    assert [c.chunk_index for c in chunks] == list(range(len(chunks)))
    assert {c.key for c in chunks} == {f"abc:experience:{i}" for i in range(len(chunks))}


# ---------- dense retriever ----------
class FakeIndex:
    def __init__(self, distances, indices):
        self.d, self.i = np.array([distances], dtype="float32"), np.array([indices])

    def search(self, q, k):
        return self.d[:, :k], self.i[:, :k]


class OneVectorModel:
    def encode(self, texts):
        return np.ones((len(texts), 4), dtype="float32")


def test_missing_faiss_results_are_ignored_not_wrapped_to_the_last_chunk():
    chunks = [Chunk(0, "only chunk", "experience", "a.pdf")]
    retriever = Retriever(OneVectorModel(), FakeIndex([0.2, 3.4e38], [0, -1]), chunks)
    results = retriever.retrieve("q", top_k=5)
    assert len(results) == 1 and results[0]["text"] == "only chunk"


def test_similarity_is_cosine_from_squared_l2():
    chunks = [Chunk(0, "near", "s", "a.pdf"), Chunk(1, "far", "s", "b.pdf")]
    # squared L2 0.4 -> cosine 0.8 ; squared L2 1.8 -> cosine 0.1 (below the 0.30 threshold)
    results = Retriever(OneVectorModel(), FakeIndex([0.4, 1.8], [0, 1]), chunks).retrieve("q", top_k=2)
    assert [r["text"] for r in results] == ["near"]
    assert results[0]["semantic_score"] == pytest.approx(0.8)


# ---------- hybrid ----------
class ListRetriever:
    def __init__(self, results):
        self.results = results

    def retrieve(self, query, top_k=3):
        return self.results[:top_k]


def r(key, text, source, **scores):
    return {"chunk_key": key, "text": text, "section": "experience", "source_file": source, **scores}


def test_identical_text_in_two_resumes_keeps_both():
    dense = ListRetriever([r("A:experience:0", "Maintained production APIs", "a.pdf", semantic_score=0.9),
                           r("B:experience:0", "Maintained production APIs", "b.pdf", semantic_score=0.9)])
    bm25 = ListRetriever([r("B:experience:0", "Maintained production APIs", "b.pdf", bm25_score=5.0),
                          r("A:experience:0", "Maintained production APIs", "a.pdf", bm25_score=5.0)])
    results = HybridRetriever(dense, bm25).retrieve("apis", top_k=5)
    assert sorted(x["source_file"] for x in results) == ["a.pdf", "b.pdf"]


def test_huge_bm25_score_cannot_dominate():
    dense = ListRetriever([r("good", "good", "a.pdf", semantic_score=0.9),
                           r("spam", "spam", "b.pdf", semantic_score=0.1)])
    bm25 = ListRetriever([r("spam", "spam", "b.pdf", bm25_score=1e9),
                          r("good", "good", "a.pdf", bm25_score=1.0)])
    results = HybridRetriever(dense, bm25, semantic_weight=0.7, bm25_weight=0.3).retrieve("q", top_k=2)
    assert results[0]["chunk_key"] == "good"           # rank-based fusion: 0.7 x rank 1 beats 0.3 x rank 1


def test_bm25_keeps_tech_tokens():
    assert tokenize("C++, C#, Node.js and .NET") == ["c++", "c#", "node.js", "and", "net"]
    chunks = [Chunk(0, "Wrote C++ services", "e", "a.pdf"), Chunk(1, "Wrote Python services", "e", "b.pdf")]
    assert BM25Retriever(chunks).retrieve("c++", top_k=1)[0]["source_file"] == "a.pdf"


def test_context_names_the_resume_for_every_block():
    context = ContextBuilder.build_context([
        {"text": "Built APIs", "section": "experience", "source_file": "Alex_Resume.pdf", "candidate_name": "Alex"},
        {"text": "Built APIs", "section": "projects", "source_file": "Sam_CV.pdf"},
    ])
    assert "[Alex · Alex_Resume.pdf · EXPERIENCE]" in context
    assert "[Sam_CV.pdf · PROJECTS]" in context
