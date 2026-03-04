from pydantic_settings import BaseSettings, SettingsConfigDict
from functools import lru_cache


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://docmind:docmind_secret@localhost:5432/docmind"
    redis_url: str = "redis://localhost:6379/0"

    qdrant_host: str = "localhost"
    qdrant_port: int = 6333
    qdrant_collection: str = "docmind_chunks"

    # Groq LLM — free API key at https://console.groq.com
    groq_api_key: str = ""
    groq_chat_model: str = "llama-3.3-70b-versatile"
    groq_large_model: str = "llama-3.3-70b-versatile"

    # fastembed — local embeddings, no API key needed
    embedding_model: str = "BAAI/bge-small-en-v1.5"
    embedding_dim: int = 384

    jwt_secret: str = "change-this-secret"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 10080  # 7 days

    google_client_id: str = ""

    upload_dir: str = "/app/uploads"
    max_upload_size_mb: int = 50

    frontend_url: str = "http://localhost:3000"

    # Chunking
    chunk_target_tokens: int = 650
    chunk_overlap_ratio: float = 0.12

    # Retrieval
    vector_top_k: int = 20
    bm25_top_k: int = 20
    final_top_k: int = 8


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
