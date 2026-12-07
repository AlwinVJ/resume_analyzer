from configs.settings import (
    SIMILARITY_THRESHOLD
)
from src.utils.logger import logger


class Retriever:
    """Dense retrieval over a FAISS IndexFlatL2 of normalised embeddings."""

    def __init__(self, model, index, chunks):
        self.model = model
        self.index = index
        self.chunks = chunks

    def retrieve(self, query, top_k=3):
        query_embedding = self.model.encode([query])

        distances, indices = self.index.search(
            query_embedding,
            min(top_k, len(self.chunks))
        )

        results = []

        for distance, idx in zip(distances[0], indices[0]):
            # FAISS returns -1 when it has fewer vectors than requested; chunks[-1] would
            # silently return the last chunk.
            if idx < 0 or idx >= len(self.chunks):
                continue

            # IndexFlatL2 returns the squared distance; for unit vectors that is 2 - 2*cosine.
            similarity = 1.0 - float(distance) / 2.0
            if similarity < SIMILARITY_THRESHOLD:
                continue

            chunk = self.chunks[idx]

            results.append({
                "chunk_key": getattr(chunk, "key", f"{chunk.source_file}:{chunk.section}:{idx}"),
                "text": chunk.text,
                "section": chunk.section,
                "source_file": chunk.source_file,
                "semantic_score": similarity
            })

        results.sort(
            key=lambda x: x["semantic_score"],
            reverse=True
        )
        logger.info("Dense retrieval returned %d chunks", len(results))
        return results
