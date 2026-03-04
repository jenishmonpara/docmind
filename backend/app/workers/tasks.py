"""
Celery worker tasks for async document processing.
"""
import asyncio
import uuid

from celery import Celery

from app.config import settings

celery_app = Celery(
    "docmind",
    broker=settings.redis_url,
    backend=settings.redis_url,
)
celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
)


@celery_app.task(name="process_document", bind=True, max_retries=2)
def process_document(self, document_id: str) -> dict:
    """
    Full document ingestion pipeline:
    parse → summarise → chunk → embed → store in Qdrant + PostgreSQL
    """
    try:
        asyncio.run(_process_document_async(document_id))
        return {"status": "success", "document_id": document_id}
    except Exception as exc:
        raise self.retry(exc=exc, countdown=10)


async def _process_document_async(document_id: str) -> None:
    from sqlalchemy import select
    from app.database import async_session_maker
    from app.models.document import Document
    from app.models.chunk import DocumentChunk
    from app.services.document_processor import parse_document, create_chunks, get_combined_text
    from app.services.embedding_service import generate_embeddings
    from app.services.qdrant_service import ensure_collection, upsert_chunks
    from app.services.llm_service import generate_document_summary

    async with async_session_maker() as db:
        result = await db.execute(select(Document).where(Document.id == document_id))
        document = result.scalar_one_or_none()
        if not document:
            raise ValueError(f"Document {document_id} not found")

        try:
            document.status = "processing"
            await db.commit()

            # 1. Parse
            pages = parse_document(document.file_path, document.file_type)
            document.pages = len(pages)

            # 2. Summarise
            combined_text = get_combined_text(pages)
            if combined_text.strip():
                summary_data = await generate_document_summary(combined_text)
                document.summary = summary_data.get("executive_summary", "")

            # 3. Chunk
            chunks = create_chunks(pages, document_id, document.original_filename)
            if not chunks:
                document.status = "ready"
                await db.commit()
                return

            # 4. Embed
            texts = [c["chunk_text"] for c in chunks]
            embeddings = await generate_embeddings(texts)

            # 5. Ensure Qdrant collection exists
            await ensure_collection()

            # 6. Upsert to Qdrant + save chunks to PostgreSQL
            qdrant_points = []
            for chunk, embedding in zip(chunks, embeddings):
                chunk_id = str(uuid.uuid4())
                qdrant_points.append(
                    {
                        "id": chunk_id,
                        "vector": embedding,
                        "payload": {
                            "user_id": document.user_id,
                            "doc_id": document_id,
                            "filename": document.original_filename,
                            "chunk_text": chunk["chunk_text"],
                            "chunk_index": chunk["chunk_index"],
                            "page_num": chunk["page_num"],
                        },
                    }
                )
                db_chunk = DocumentChunk(
                    id=chunk_id,
                    doc_id=document_id,
                    user_id=document.user_id,
                    filename=document.original_filename,
                    chunk_text=chunk["chunk_text"],
                    chunk_index=chunk["chunk_index"],
                    page_num=chunk["page_num"],
                    token_count=chunk.get("token_count", 0),
                    qdrant_id=chunk_id,
                )
                db.add(db_chunk)

            await upsert_chunks(qdrant_points)

            document.status = "ready"
            await db.commit()

        except Exception as exc:
            document.status = "error"
            document.error_message = str(exc)[:1000]
            await db.commit()
            raise
