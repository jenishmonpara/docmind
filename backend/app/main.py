from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import create_tables
from app.services.qdrant_service import ensure_collection
from app.api.auth import router as auth_router
from app.api.documents import router as documents_router
from app.api.query import router as query_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    await create_tables()
    await ensure_collection()
    yield
    # Shutdown (nothing to clean up for now)


app = FastAPI(
    title="DocMind AI",
    description="Intelligent document analysis with grounded RAG",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url, "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(documents_router)
app.include_router(query_router)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "docmind-api"}
