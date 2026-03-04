"""
Document parsing and chunking service.
Handles PDF (text + scanned), DOCX, TXT, PNG/JPG.
"""
import os
from typing import Any

import fitz  # PyMuPDF
import pytesseract
from PIL import Image
import docx
import tiktoken

from app.config import settings

_TOKENIZER = tiktoken.encoding_for_model("gpt-4o-mini")


def _count_tokens(text: str) -> int:
    return len(_TOKENIZER.encode(text))


def _chunk_page_text(
    text: str,
    page_num: int,
    filename: str,
) -> list[dict[str, Any]]:
    """Split a single page's text into overlapping token chunks."""
    tokens = _TOKENIZER.encode(text)
    chunks: list[dict[str, Any]] = []
    target = settings.chunk_target_tokens
    overlap = int(target * settings.chunk_overlap_ratio)

    start = 0
    local_idx = 0
    while start < len(tokens):
        end = min(start + target, len(tokens))
        chunk_tokens = tokens[start:end]
        chunks.append(
            {
                "chunk_text": _TOKENIZER.decode(chunk_tokens),
                "page_num": page_num,
                "filename": filename,
                "token_count": len(chunk_tokens),
                "_local_idx": local_idx,
            }
        )
        if end == len(tokens):
            break
        start = end - overlap
        local_idx += 1

    return chunks


def _parse_pdf(file_path: str) -> list[dict[str, Any]]:
    doc = fitz.open(file_path)
    pages: list[dict[str, Any]] = []
    for i in range(len(doc)):
        page = doc[i]
        text = page.get_text("text")
        # Fall back to OCR when the page has almost no selectable text
        if len(text.strip()) < 50:
            pix = page.get_pixmap(dpi=200)
            img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
            text = pytesseract.image_to_string(img)
        if text.strip():
            pages.append({"page_num": i + 1, "text": text})
    doc.close()
    return pages


def _parse_docx(file_path: str) -> list[dict[str, Any]]:
    document = docx.Document(file_path)
    paragraphs = [p.text for p in document.paragraphs if p.text.strip()]
    # Tables
    for table in document.tables:
        for row in table.rows:
            row_text = " | ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
            if row_text:
                paragraphs.append(row_text)
    full_text = "\n\n".join(paragraphs)
    return [{"page_num": 1, "text": full_text}]


def _parse_txt(file_path: str) -> list[dict[str, Any]]:
    with open(file_path, "r", encoding="utf-8", errors="replace") as f:
        text = f.read()
    return [{"page_num": 1, "text": text}]


def _parse_image(file_path: str) -> list[dict[str, Any]]:
    img = Image.open(file_path)
    text = pytesseract.image_to_string(img)
    return [{"page_num": 1, "text": text}]


def parse_document(file_path: str, file_type: str) -> list[dict[str, Any]]:
    """
    Parse a document file into a list of pages.
    Each page: {"page_num": int, "text": str}
    """
    ft = file_type.lower().lstrip(".")
    parsers = {
        "pdf": _parse_pdf,
        "docx": _parse_docx,
        "txt": _parse_txt,
        "png": _parse_image,
        "jpg": _parse_image,
        "jpeg": _parse_image,
    }
    parser = parsers.get(ft)
    if not parser:
        raise ValueError(f"Unsupported file type: {ft}")
    return parser(file_path)


def create_chunks(
    pages: list[dict[str, Any]],
    doc_id: str,
    filename: str,
) -> list[dict[str, Any]]:
    """
    Convert parsed pages into a flat list of chunks with global indices.
    Each chunk: {chunk_text, page_num, filename, doc_id, chunk_index, token_count}
    """
    all_chunks: list[dict[str, Any]] = []
    global_idx = 0
    for page in pages:
        page_chunks = _chunk_page_text(page["text"], page["page_num"], filename)
        for chunk in page_chunks:
            chunk["doc_id"] = doc_id
            chunk["chunk_index"] = global_idx
            del chunk["_local_idx"]
            all_chunks.append(chunk)
            global_idx += 1
    return all_chunks


def get_combined_text(pages: list[dict[str, Any]], max_chars: int = 12000) -> str:
    """Return the first max_chars of combined page text for summarisation."""
    combined = " ".join(p["text"] for p in pages)
    return combined[:max_chars]
