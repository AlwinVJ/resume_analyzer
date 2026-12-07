import json
import os
from dataclasses import asdict
from pathlib import Path

import faiss

from src.utils.logger import logger

class VectorIndex:
    def __init__(self, dimension):
        logger.info("Initializing FAISS index")

        self.index = faiss.IndexFlatL2(dimension)

    def add_embeddings(self, embeddings):
        logger.info(f"Adding {len(embeddings)} embeddings to FAISS")
        self.index.add(embeddings)
    
    def search(self, query_embedding, top_k=3):
        distances, indices = self.index.search(
            query_embedding,
            top_k
        )
        return distances, indices
    
    def save_index(self, file_path):
        target = Path(file_path)
        target.parent.mkdir(parents=True, exist_ok=True)
        tmp = target.with_name(f"{target.name}.tmp")
        logger.info(
            f"Saving FAISS index "
            f"to {target}"
        )
        faiss.write_index(self.index, str(tmp))
        os.replace(tmp, target)
    
    def load_index(self, file_path):
        target = Path(file_path)
        logger.info(
            f"Loading FAISS index "
            f"from {target}"
        )
        self.index = faiss.read_index(str(target))

    def save_metadata(self, chunks, file_path):
        """Chunks are stored as JSON (not pickle, which can run code when loaded)."""
        target = Path(file_path)
        target.parent.mkdir(parents=True, exist_ok=True)
        tmp = target.with_name(f"{target.name}.tmp")
        logger.info(f"Saving metadata to {target}")
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump([asdict(c) for c in chunks], f, ensure_ascii=False)
        os.replace(tmp, target)

    def load_metadata(self, file_path):
        from src.rag.schemas import Chunk
        logger.info(f"Loading metadata from {file_path}")
        with open(file_path, encoding="utf-8") as f:
            return [Chunk(**item) for item in json.load(f)]
