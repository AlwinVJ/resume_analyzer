"""Hybrid retrieval: dense (embeddings) + BM25 (exact words), fused with Reciprocal Rank Fusion.

Fixes over the first version:
* Results are merged by a stable chunk key (resume, section, position), not by the chunk
  text, so two resumes that share a sentence no longer overwrite each other.
* Raw dense scores (cosine, about 0..1) and BM25 scores (unbounded) are not added together.
  Each list contributes by rank instead: weight / (RRF_K + rank). A very large BM25 score
  can therefore not outweigh the dense side; SEMANTIC_WEIGHT / BM25_WEIGHT still set the mix.
"""
from configs.settings import (
    SEMANTIC_WEIGHT,
    BM25_WEIGHT
)

from src.utils.logger import logger

RRF_K = 60


def _key(result: dict) -> str:
    return result.get("chunk_key") or f"{result['source_file']}:{result['section']}:{result['text'][:50]}"


class HybridRetriever:
    def __init__(self, semantic_retriever, bm25_retriever,
                 semantic_weight: float = SEMANTIC_WEIGHT, bm25_weight: float = BM25_WEIGHT):
        self.semantic_retriever = semantic_retriever
        self.bm25_retriever = bm25_retriever
        self.semantic_weight = semantic_weight
        self.bm25_weight = bm25_weight

    def retrieve(self, query, top_k=3, candidates_per_list=None):
        depth = candidates_per_list or max(top_k * 3, 10)
        lists = [
            (self.semantic_retriever.retrieve(query, top_k=depth), self.semantic_weight, "semantic_rank"),
            (self.bm25_retriever.retrieve(query, top_k=depth), self.bm25_weight, "bm25_rank"),
        ]

        combined = {}
        for results, weight, rank_field in lists:
            for rank, result in enumerate(results, start=1):
                key = _key(result)
                entry = combined.setdefault(key, {**result, "hybrid_score": 0.0})
                entry.update({k: v for k, v in result.items() if k not in entry})
                entry[rank_field] = rank
                entry["hybrid_score"] += weight / (RRF_K + rank)

        ranked_results = sorted(combined.values(), key=lambda x: x["hybrid_score"], reverse=True)
        logger.info("Hybrid retrieval completed (%d unique chunks)", len(ranked_results))
        return ranked_results[:top_k]
