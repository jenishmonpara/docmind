import os
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc

from app.config import settings
from app.database import get_db
from app.models.document import Document
from app.models.user import User
from app.schemas.document import DocumentOut, DocumentListResponse, DocumentUploadResponse
from app.utils.auth import get_current_user
from app.services.qdrant_service import delete_document_vectors

router = APIRouter(prefix="/documents", tags=["documents"])

ALLOWED_TYPES = {"pdf", "docx", "txt", "png", "jpg", "jpeg"}


def _get_file_type(filename: str) -> str:
    return Path(filename).suffix.lstrip(".").lower()


@router.post("/upload", response_model=DocumentUploadResponse, status_code=status.HTTP_202_ACCEPTED)
async def upload_document(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Validate file type
    file_type = _get_file_type(file.filename or "")
    if file_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{file_type}'. Allowed: {', '.join(ALLOWED_TYPES)}",
        )

    # Read file and check size
    content = await file.read()
    size_mb = len(content) / (1024 * 1024)
    if size_mb > settings.max_upload_size_mb:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds {settings.max_upload_size_mb} MB limit",
        )

    # Save to disk
    doc_id = str(uuid.uuid4())
    user_upload_dir = Path(settings.upload_dir) / current_user.id / doc_id
    user_upload_dir.mkdir(parents=True, exist_ok=True)

    safe_filename = f"{doc_id}.{file_type}"
    file_path = user_upload_dir / safe_filename
    with open(file_path, "wb") as f:
        f.write(content)

    # Create DB record
    document = Document(
        id=doc_id,
        user_id=current_user.id,
        filename=safe_filename,
        original_filename=file.filename or safe_filename,
        file_path=str(file_path),
        file_type=file_type,
        file_size=len(content),
        status="queued",
    )
    db.add(document)
    await db.commit()

    # Enqueue Celery processing task
    from app.workers.tasks import process_document
    process_document.delay(doc_id)

    return DocumentUploadResponse(
        id=doc_id,
        original_filename=file.filename or safe_filename,
        status="queued",
        message="Document uploaded successfully and queued for processing.",
    )


@router.get("", response_model=DocumentListResponse)
async def list_documents(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Document)
        .where(Document.user_id == current_user.id)
        .order_by(desc(Document.created_at))
    )
    documents = result.scalars().all()
    return DocumentListResponse(
        documents=[DocumentOut.model_validate(d) for d in documents],
        total=len(documents),
    )


@router.get("/{doc_id}", response_model=DocumentOut)
async def get_document(
    doc_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Document).where(Document.id == doc_id, Document.user_id == current_user.id)
    )
    document = result.scalar_one_or_none()
    if not document:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
    return DocumentOut.model_validate(document)


@router.delete("/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    doc_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Document).where(Document.id == doc_id, Document.user_id == current_user.id)
    )
    document = result.scalar_one_or_none()
    if not document:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    # Delete from Qdrant
    try:
        await delete_document_vectors(doc_id)
    except Exception:
        pass  # Don't fail delete if Qdrant removal fails

    # Delete file
    try:
        if os.path.exists(document.file_path):
            os.remove(document.file_path)
    except OSError:
        pass

    await db.delete(document)
    await db.commit()
