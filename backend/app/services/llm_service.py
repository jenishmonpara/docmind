"""
LLM service using Groq (free tier — llama-3.3-70b-versatile).
Groq's Python SDK is fully OpenAI-compatible, so the interface is identical.
"""
import json
from typing import Any, AsyncGenerator

from groq import AsyncGroq

from app.config import settings

_client: AsyncGroq | None = None

_DEEP_ANALYSIS_KEYWORDS = {"compare", "analyze deeply", "cross-document", "contrast", "detailed analysis"}

_SYSTEM_PROMPT = """You are DocMind AI, an expert document analyst.
Answer questions strictly based on the provided document context.
Be precise, clear, and always cite your sources using [Document: filename, Page: N] notation.
If the context does not contain enough information to answer, say so clearly."""


def _get_client() -> AsyncGroq:
    global _client
    if _client is None:
        _client = AsyncGroq(api_key=settings.groq_api_key)
    return _client


def _select_model(query: str) -> str:
    query_lower = query.lower()
    if any(kw in query_lower for kw in _DEEP_ANALYSIS_KEYWORDS):
        return settings.groq_large_model
    return settings.groq_chat_model


def _build_context(chunks: list[dict[str, Any]]) -> str:
    parts: list[str] = []
    for chunk in chunks:
        parts.append(
            f"[Document: {chunk['filename']}, Page: {chunk['page_num']}]\n{chunk['chunk_text']}"
        )
    return "\n\n---\n\n".join(parts)


async def stream_answer(
    query: str,
    chunks: list[dict[str, Any]],
) -> AsyncGenerator[str, None]:
    """
    Stream the LLM answer token by token.
    Yields raw token strings.
    """
    client = _get_client()
    model = _select_model(query)
    context = _build_context(chunks)

    messages = [
        {"role": "system", "content": _SYSTEM_PROMPT},
        {
            "role": "user",
            "content": f"Context:\n{context}\n\nQuestion: {query}",
        },
    ]

    stream = await client.chat.completions.create(
        model=model,
        messages=messages,
        stream=True,
        temperature=0.2,
        max_tokens=1500,
    )

    async for chunk in stream:
        delta = chunk.choices[0].delta
        if delta.content:
            yield delta.content


async def generate_document_summary(text: str) -> dict[str, Any]:
    """
    Generate a structured summary for a document during indexing.
    Returns {executive_summary, key_entities}
    """
    client = _get_client()

    prompt = f"""Analyse the following document text and return a JSON object with:
- executive_summary: 2-3 sentence summary
- key_entities: list of up to 10 important names, organisations, dates, or terms

Text:
{text[:8000]}

Return ONLY valid JSON, no markdown fences."""

    response = await client.chat.completions.create(
        model=settings.groq_chat_model,
        messages=[{"role": "user", "content": prompt}],
        temperature=0,
        max_tokens=500,
        response_format={"type": "json_object"},
    )

    try:
        return json.loads(response.choices[0].message.content or "{}")
    except json.JSONDecodeError:
        return {"executive_summary": "", "key_entities": []}
