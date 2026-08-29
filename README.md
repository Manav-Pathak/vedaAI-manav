# VedaAI — Assessment Extraction & Answer Mapping

Upload a **question paper** and a **student answer sheet** (PDF or images). The app
extracts every question in printed order, locates each handwritten answer, maps
answers to questions, highlights the exact region on the answer sheet, and grades
each response with AI feedback.

- **Frontend:** React + Vite (single-page app). PDFs/images are rendered to page
  images in the browser with `pdf.js`, then sent page-by-page to the backend.
- **Backend:** FastAPI. Wraps Google **Gemini** (`gemini-3.7-flash`) with structured
  (JSON-schema) outputs for question extraction, answer detection + bounding boxes,
  and grading.
- **Storage:** none. Everything is in-memory / per-request.

```
frontend/          React + Vite SPA
  src/App.tsx       whole UI (upload → processing → results)
  src/styles.css
  src/main.tsx
  index.html
  vite.config.ts    dev server + /api proxy to the backend
backend/            FastAPI service
  app.py            routes: /api/health, /api/extract/questions,
                            /api/extract/answers, /api/grade
  config.py         env settings (pydantic-settings)
  schemas.py        pydantic request/response models
  gemini_service.py Gemini prompts + structured calls
main.py             backend entrypoint (uvicorn)
pyproject.toml      Python deps (managed with uv)
```

## Prerequisites

- Python 3.12+ and [uv](https://docs.astral.sh/uv/)
- Node.js 20+
- A Google AI Studio key: https://aistudio.google.com/apikey

## 1. Backend

```bash
cp .env.example .env          # then set GEMINI_API_KEY in .env
uv sync
uv run python main.py         # serves http://localhost:8000  (docs at /docs)
```

## 2. Frontend

```bash
cd frontend
npm install
npm run dev                   # serves http://localhost:5173
```

Open http://localhost:5173. The Vite dev server proxies `/api/*` to the backend on
port 8000, so no CORS setup is needed for local development.

## Configuration

Backend (`.env`):

| Variable | Default | Notes |
| --- | --- | --- |
| `GEMINI_API_KEY` | — | required |
| `GEMINI_MODEL` | `gemini-3.7-flash` | |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:4173` | comma-separated |
| `MAX_UPLOAD_MB` | `8` | per rendered page |

Frontend (`frontend/.env`, optional): set `VITE_API_BASE_URL` only if the backend is
on a different origin; leave blank to use the dev proxy.

## Flow

Question Extraction → Answer Extraction → Answer Mapping → Grading/Feedback

The frontend renders each uploaded file to page images, calls `/api/extract/questions`
per question page (preserving printed numbering, treating sub-parts like `11(a)` /
`11(b)` as separate entries), then `/api/extract/answers` per answer page (returning
normalized `[ymin, xmin, ymax, xmax]` regions on a 0–1000 scale, handling out-of-order,
unanswered, unmatched, and multi-page answers), and finally `/api/grade`.

## Notes / limitations

- Model id `gemini-3.7-flash` is set via `GEMINI_MODEL`; change it there if needed.
- Accuracy depends on scan quality and handwriting legibility.
- No auth, no database — in-memory only, intended to run locally.
