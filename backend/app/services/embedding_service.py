"""
Local embedding service using fastembed (ONNX-based, no API key required).
Model: BAAI/bge-small-en-v1.5  →  384-dimensional vectors.
"""
import asyncio

from fastembed import TextEmbedding

from app.config import settings

_model: TextEmbedding | None = None


def _get_model() -> TextEmbedding:
    global _model
    if _model is None:
        # Downloaded once to ~/.cache/fastembed on first run (~130 MB)
        _model = TextEmbedding(model_name=settings.embedding_model)
    return _model


def _embed_sync(texts: list[str]) -> list[list[float]]:
    model = _get_model()
    return [vec.tolist() for vec in model.embed(texts)]


async def generate_embeddings(texts: list[str]) -> list[list[float]]:
    """
    Generate embeddings for a list of texts.
    Runs the CPU-bound ONNX model in a thread to avoid blocking the event loop.
    """
    if not texts:
        return []
    return await asyncio.to_thread(_embed_sync, texts)


async def generate_single_embedding(text: str) -> list[float]:
    """Embed a single string (e.g., a query)."""
    results = await generate_embeddings([text])
    return results[0]
