import re

from rank_bm25 import BM25Plus

from src.utils.logger import logger

_TOKEN = re.compile(r"[a-z0-9][a-z0-9+#.]*[a-z0-9+#]|[a-z0-9]")


def tokenize(text: str) -> list[str]:
    """Lowercase words, keeping tech names like c++, c#, node.js together."""
    return _TOKEN.findall((text or "").lower())


class BM25Retriever:
    """BM25+ keyword retrieval. Unlike BM25Okapi, BM25+ keeps a positive weight for words that
    appear in many chunks, which matters for small collections such as one resume's chunks."""

    def __init__(self, chunks):
        self.chunks = chunks
        self._tokens = [set(tokenize(chunk.text)) for chunk in chunks]
        self.bm25 = BM25Plus([tokenize(chunk.text) or ["_"] for chunk in chunks]) if chunks else None

    def retrieve(self, query, top_k=3):
        if not self.bm25 or not tokenize(query):
            return []
        query_tokens = tokenize(query)
        scores = self.bm25.get_scores(query_tokens)
        # Only chunks that contain at least one query word count as keyword hits.
        hits = [(i, s) for i, s in enumerate(scores) if self._tokens[i] & set(query_tokens)]
        ranked = sorted(hits, key=lambda x: x[1], reverse=True)

        results = []
        for idx, score in ranked[:top_k]:
            chunk = self.chunks[idx]
            results.append({
                "chunk_key": getattr(chunk, "key", f"{chunk.source_file}:{chunk.section}:{idx}"),
                "text": chunk.text,
                "section": chunk.section,
                "source_file": chunk.source_file,
                "bm25_score": float(score)
            })
        logger.debug("BM25 retrieval returned %d chunks", len(results))
        return results
