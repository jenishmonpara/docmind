from pydantic import BaseModel


class QueryRequest(BaseModel):
    text: str
    doc_ids: list[str] | None = None  # None = query all user docs


class Reference(BaseModel):
    doc_id: str
    doc_name: str
    page_num: int
    excerpt: str
    chunk_index: int


class QueryResponse(BaseModel):
    answer: str
    references: list[Reference]
