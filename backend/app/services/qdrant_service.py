"""
Qdrant vector store service.
Collection: docmind_chunks
  id      → uuid string (matches PostgreSQL chunk id)
  vector  → 384-dim float (BAAI/bge-small-en-v1.5 via fastembed)
  payload → {user_id, doc_id, filename, chunk_text, chunk_index, page_num}
"""
from typing import Any

from qdrant_client import AsyncQdrantClient
from qdrant_client.models import (
    Distance,
    VectorParams,
    PointStruct,
    Filter,
    FieldCondition,
    MatchValue,
    MatchAny,
    ScoredPoint,
)

from app.config import settings

_client: AsyncQdrantClient | None = None


def _get_client() -> AsyncQdrantClient:
    global _client
    if _client is None:
        _client = AsyncQdrantClient(host=settings.qdrant_host, port=settings.qdrant_port)
    return _client


async def ensure_collection() -> None:
    """Create the Qdrant collection if it does not already exist."""
    client = _get_client()
    existing = await client.get_collections()
    names = [c.name for c in existing.collections]
    if settings.qdrant_collection not in names:
        await client.create_collection(
            collection_name=settings.qdrant_collection,
            vectors_config=VectorParams(
                size=settings.embedding_dim,
                distance=Distance.COSINE,
            ),
        )


async def upsert_chunks(points: list[dict[str, Any]]) -> None:
    """
    Upsert a batch of chunk vectors into Qdrant.
    Each point: {id: str, vector: list[float], payload: dict}
    """
    client = _get_client()
    qdrant_points = [
        PointStruct(id=p["id"], vector=p["vector"], payload=p["payload"])
        for p in points
    ]
    await client.upsert(
        collection_name=settings.qdrant_collection,
        points=qdrant_points,
    )


async def search_similar(
    query_vector: list[float],
    user_id: str,
    doc_ids: list[str] | None = None,
    top_k: int = 20,
) -> list[ScoredPoint]:
    """
    Vector similarity search filtered by user_id (and optionally doc_ids).
    Returns top_k scored points.
    """
    client = _get_client()

    must_conditions = [
        FieldCondition(key="user_id", match=MatchValue(value=user_id))
    ]
    if doc_ids:
        must_conditions.append(
            FieldCondition(key="doc_id", match=MatchAny(any=doc_ids))
        )

    results = await client.search(
        collection_name=settings.qdrant_collection,
        query_vector=query_vector,
        query_filter=Filter(must=must_conditions),
        limit=top_k,
        with_payload=True,
    )
    return results


async def delete_document_vectors(doc_id: str) -> None:
    """Remove all vectors belonging to a document."""
    client = _get_client()
    await client.delete(
        collection_name=settings.qdrant_collection,
        points_selector=Filter(
            must=[FieldCondition(key="doc_id", match=MatchValue(value=doc_id))]
        ),
    )
