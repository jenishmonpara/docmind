"""
Hybrid retrieval: vector search (Qdrant) + BM25 (PostgreSQL chunks) merged via RRF.
"""
from typing import Any

from rank_bm25 import BM25Okapi
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models.chunk import DocumentChunk
from app.services.embedding_service import generate_single_embedding
from app.services.qdrant_service import search_similar


def _tokenize(text: str) -> list[str]:
    return text.lower().split()


def _reciprocal_rank_fusion(
    *ranked_lists: list[str],
    k: int = 60,
) -> list[tuple[str, float]]:
    """
    Merge multiple ranked lists using Reciprocal Rank Fusion.
    Returns a list of (id, score) sorted by descending score.
    """
    scores: dict[str, float] = {}
    for ranked in ranked_lists:
        for rank, item_id in enumerate(ranked, start=1):
            scores[item_id] = scores.get(item_id, 0.0) + 1.0 / (k + rank)
    return sorted(scores.items(), key=lambda x: x[1], reverse=True)


async def hybrid_search(
    query: str,
    user_id: str,
    db: AsyncSession,
    doc_ids: list[str] | None = None,
    top_k: int | None = None,
) -> list[dict[str, Any]]:
    """
    Perform hybrid retrieval and return top_k chunk dicts with metadata.
    """
    top_k = top_k or settings.final_top_k

    # 1. Vector search
    query_vector = await generate_single_embedding(query)
    vector_results = await search_similar(
        query_vector, user_id, doc_ids, top_k=settings.vector_top_k
    )
    vector_ranked_ids = [str(r.id) for r in vector_results]
    vector_payloads = {str(r.id): r.payload for r in vector_results}

    # 2. BM25 search — load chunks from PostgreSQL
    stmt = select(DocumentChunk).where(DocumentChunk.user_id == user_id)
    if doc_ids:
        stmt = stmt.where(DocumentChunk.doc_id.in_(doc_ids))
    result = await db.execute(stmt)
    all_chunks = result.scalars().all()

    bm25_ranked_ids: list[str] = []
    chunk_map: dict[str, DocumentChunk] = {}

    if all_chunks:
        corpus = [_tokenize(c.chunk_text) for c in all_chunks]
        bm25 = BM25Okapi(corpus)
        scores = bm25.get_scores(_tokenize(query))
        sorted_indices = sorted(range(len(all_chunks)), key=lambda i: scores[i], reverse=True)
        for idx in sorted_indices[: settings.bm25_top_k]:
            chunk = all_chunks[idx]
            bm25_ranked_ids.append(chunk.id)
            chunk_map[chunk.id] = chunk

    # 3. RRF merge
    fused = _reciprocal_rank_fusion(vector_ranked_ids, bm25_ranked_ids)

    # 4. Build final result list
    seen_ids: set[str] = set()
    final_chunks: list[dict[str, Any]] = []

    for chunk_id, _score in fused[:top_k]:
        if chunk_id in seen_ids:
            continue
        seen_ids.add(chunk_id)

        if chunk_id in vector_payloads:
            payload = vector_payloads[chunk_id]
            final_chunks.append(
                {
                    "id": chunk_id,
                    "doc_id": payload.get("doc_id", ""),
                    "filename": payload.get("filename", ""),
                    "chunk_text": payload.get("chunk_text", ""),
                    "chunk_index": payload.get("chunk_index", 0),
                    "page_num": payload.get("page_num", 1),
                }
            )
        elif chunk_id in chunk_map:
            chunk = chunk_map[chunk_id]
            final_chunks.append(
                {
                    "id": chunk_id,
                    "doc_id": chunk.doc_id,
                    "filename": chunk.filename,
                    "chunk_text": chunk.chunk_text,
                    "chunk_index": chunk.chunk_index,
                    "page_num": chunk.page_num,
                }
            )

    return final_chunks
