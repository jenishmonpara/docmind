# DocMind AI

> Upload documents. Ask questions. Get grounded answers with precise citations.

DocMind AI is a full-stack RAG (Retrieval-Augmented Generation) platform that lets you upload PDFs, Word docs, images, and text files, then query them using natural language. Answers are always backed by references — document name, page number, and exact excerpt.

---

## Phase 1 Features

- **Document Upload** — Drag-and-drop PDF, DOCX, TXT, PNG/JPG (including scanned docs with OCR)
- **Full Indexing Pipeline** — Parse → Summarize → Chunk → Embed → Qdrant vector store
- **Hybrid Search** — BM25 keyword + vector similarity merged via Reciprocal Rank Fusion
- **RAG Q&A** — GPT-4o-mini with streaming responses
- **Grounded References** — Every answer shows source doc, page number, and exact excerpt
- **Google OAuth** — Sign in with Google, per-user document isolation
- **Async Processing** — Celery + Redis for background document ingestion

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14, TypeScript, Tailwind CSS, shadcn/ui, NextAuth.js |
| Backend | FastAPI, SQLAlchemy 2.0, PostgreSQL |
| Async Workers | Celery + Redis |
| Vector Store | Qdrant |
| Embeddings | OpenAI text-embedding-3-small |
| LLM | GPT-4o-mini / GPT-4o |
| Document Parsing | PyMuPDF, python-docx, pytesseract |

---

## Quick Start

### Prerequisites
- Docker and Docker Compose
- OpenAI API key
- Google OAuth credentials (from Google Cloud Console)

### 1. Clone and configure

```bash
git clone https://github.com/jenishmonpara/docmind
cd docmind
```

Copy and fill in the environment files:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

### 2. Set up Google OAuth

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create OAuth 2.0 credentials (Web Application)
3. Add `http://localhost:3000/api/auth/callback/google` as an authorized redirect URI
4. Copy Client ID and Client Secret into your `.env` files

### 3. Start backend services

```bash
docker-compose up -d
```

This starts: PostgreSQL, Redis, Qdrant, FastAPI backend, and Celery worker.

### 4. Start frontend (development)

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000

---

## Environment Variables

### Backend (`backend/.env`)

```
DATABASE_URL=postgresql+asyncpg://docmind:docmind_secret@postgres:5432/docmind
REDIS_URL=redis://redis:6379/0
QDRANT_HOST=qdrant
QDRANT_PORT=6333
OPENAI_API_KEY=sk-...
JWT_SECRET=your-super-secret-jwt-key
GOOGLE_CLIENT_ID=your-google-client-id
UPLOAD_DIR=/app/uploads
```

### Frontend (`frontend/.env.local`)

```
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=your-nextauth-secret
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
NEXT_PUBLIC_API_URL=http://localhost:8000
```

---

## Project Structure

```
docmind/
├── frontend/          # Next.js 14 App
├── backend/           # FastAPI + Celery
└── docker-compose.yml
```
