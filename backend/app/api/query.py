import json

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.user import User
from app.schemas.query import QueryRequest
from app.services.retrieval_service import hybrid_search
from app.services.llm_service import stream_answer
from app.utils.auth import get_current_user

router = APIRouter(prefix="/query", tags=["query"])


@router.post("")
async def query_documents(
    request: QueryRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    RAG query endpoint with SSE streaming.

    Event types:
      data: {"type": "token", "content": "..."} — streamed LLM tokens
      data: {"type": "references", "data": [...]}  — source citations
      data: [DONE]
    """
    if not request.text.strip():
        raise HTTPException(status_code=400, detail="Query text cannot be empty")

    async def event_stream():
        try:
            # Retrieve relevant chunks
            chunks = await hybrid_search(
                query=request.text,
                user_id=current_user.id,
                db=db,
                doc_ids=request.doc_ids,
            )

            if not chunks:
                no_context = json.dumps(
                    {"type": "token", "content": "No relevant content found in the selected documents."}
                )
                yield f"data: {no_context}\n\n"
                yield "data: [DONE]\n\n"
                return

            # Stream LLM answer
            async for token in stream_answer(request.text, chunks):
                payload = json.dumps({"type": "token", "content": token})
                yield f"data: {payload}\n\n"

            # Send references after the answer is complete
            references = [
                {
                    "doc_id": c["doc_id"],
                    "doc_name": c["filename"],
                    "page_num": c["page_num"],
                    "excerpt": c["chunk_text"][:300],
                    "chunk_index": c["chunk_index"],
                }
                for c in chunks
            ]
            refs_payload = json.dumps({"type": "references", "data": references})
            yield f"data: {refs_payload}\n\n"
            yield "data: [DONE]\n\n"

        except Exception as exc:
            error_payload = json.dumps({"type": "error", "content": str(exc)})
            yield f"data: {error_payload}\n\n"
            yield "data: [DONE]\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
