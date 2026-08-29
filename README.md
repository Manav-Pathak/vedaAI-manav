# VedaAI — Assessment Extraction & Answer Mapping

VedaAI helps a teacher upload a question paper and one handwritten answer sheet,
then understand which question was answered, where the answer appears, and which
questions were left unanswered.

The application extracts questions in their printed order, treats labelled
sub-parts as separate questions, detects handwritten answer regions, maps answers
even when they are written out of order, and presents AI-assisted grading and
feedback. Clicking a question highlights its exact answer region on the original
answer sheet.

## Features

- PDF and image uploads for both the question paper and answer sheet
- Browser-side PDF rendering and visible processing progress
- Printed question-number and sub-part preservation
- Out-of-order, unanswered, unmatched, and multi-page answer handling
- Exact normalized answer-region bounding boxes
- Grade-aware highlights: green for full marks, red for zero, and light orange
  for partial marks
- Per-question scores, expected answers, and concise AI feedback
- Responsive teacher review interface
- No authentication, database, or persistent document storage

## Repository overview

```text
frontend/                    React and Vite single-page application
  src/App.tsx                Upload, processing, mapping, and results UI
  src/styles.css             Responsive layout and visual states
  vite.config.ts             Local /api proxy configuration
  vercel.json                Vercel build configuration
  .env.example               Frontend API URL example

backend/                     FastAPI application
  app.py                     API routes, upload validation, and CORS
  config.py                  Environment-backed settings
  schemas.py                 Pydantic request and response models
  gemini_service.py          Gemini prompts, structured output, and fallback logic
  tests/                     Backend unit tests

main.py                      Local backend entry point
render.yaml                  Render backend Blueprint
pyproject.toml / uv.lock     Python dependencies and lockfile
.env.example                 Backend environment-variable example
```

## Tech stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| Frontend | React 19, TypeScript, Vite | Upload and assessment-review experience |
| Document rendering | PDF.js, browser Canvas API | Converts PDFs/images into page JPEGs before upload |
| UI | CSS, Lucide React | Responsive interface and icons |
| Backend | FastAPI, Uvicorn, Python 3.12 | Upload endpoints and AI orchestration |
| Validation | Pydantic | Structured API and Gemini responses |
| AI | Google Gemini | Question extraction, answer mapping, and grading |
| Package management | npm, uv | Reproducible frontend and backend installs |
| Deployment configuration | Vercel + Render | Optional hosted-demo configuration |

## Brief explanation of the approach

The core pipeline is:

```text
Question extraction → Answer extraction → Answer mapping → Grading and feedback
```

1. The browser renders every PDF page to a compressed JPEG. Image uploads are
   normalized through the same canvas pipeline.
2. Question pages are processed in order through `POST /api/extract/questions`.
   Gemini returns structured question IDs, printed numbers, text, marks, and page
   positions. The frontend preserves the final cross-page order.
3. Each answer-sheet page is sent to `POST /api/extract/answers` along with the
   extracted question list and a small continuation context from the previous
   page.
4. Gemini returns a transcript, exact question mapping, confidence, and one or
   more normalized `[ymin, xmin, ymax, xmax]` boxes on a `0..1000` scale.
5. Matching blocks are merged by question ID, including answers that continue on
   another page. Unmatched blocks stay visible for manual review.
6. `POST /api/grade` returns one structured result per question. Missing answers
   receive an unanswered result, while detected answers receive a score, status,
   expected answer, and feedback.
7. The answer viewer projects the normalized boxes back over the displayed page
   and colors them according to the awarded score.

## Local setup

### Prerequisites

- [Git](https://git-scm.com/downloads)
- [Python 3.12+](https://www.python.org/downloads/)
- [uv](https://docs.astral.sh/uv/getting-started/installation/)
- [Node.js 20+](https://nodejs.org/)
- A [Google AI Studio API key](https://aistudio.google.com/app/apikey)

### 1. Clone the repository

```bash
git clone https://github.com/Manav-Pathak/vedaAI-manav.git
cd vedaAI-manav
```

### 2. Configure the backend

Create a local `.env` file from the included example.

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

macOS or Linux:

```bash
cp .env.example .env
```

Open `.env` and replace the placeholder with your Google AI Studio key:

```env
GEMINI_API_KEY=your_google_ai_studio_key
```

The remaining defaults work for local development.

### 3. Install and start the backend

```bash
uv sync --frozen
uv run python main.py
```

The API is available at `http://localhost:8000`; interactive documentation is at
`http://localhost:8000/docs`.

### 4. Install and start the frontend

In another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. During local development, Vite proxies `/api/*` to
`http://localhost:8000`, so `VITE_API_BASE_URL` can remain unset.

Keep both terminals running while using the application. Upload a question paper
and answer sheet, then select **Start Mapping** to run extraction, mapping, and
grading.

### 5. Run verification checks (optional)

From the repository root:

```bash
uv run pytest
cd frontend
npm run build
```

## Environment variables

### Backend

| Variable | Default | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | none | Required Google AI Studio key |
| `GEMINI_MODEL` | `gemini-3.6-flash` | Primary extraction and grading model |
| `GEMINI_FALLBACK_MODELS` | `gemini-3.5-flash` | Comma-separated transient-failure fallbacks |
| `GEMINI_REQUEST_TIMEOUT_SECONDS` | `25` | Timeout for each model attempt |
| `CORS_ORIGINS` | local Vite URLs | Comma-separated allowed frontend origins |
| `MAX_UPLOAD_MB` | `8` | Maximum size of each rendered page sent to the API |

### Frontend

| Variable | Local default | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | empty | Public backend URL for a deployed frontend, without a trailing slash |

The frontend's 30 MB limit applies to each selected source upload. The backend's
8 MB limit applies to each compressed page rendered from that source document.

## AI model and API used

The backend uses Google's official `google-genai` Python SDK and the Gemini API.
The default primary model is `gemini-3.6-flash`, with
`gemini-3.5-flash` configured as a fallback for transient failures. Both are
configurable through `.env` without changing the code.

Gemini receives rendered document-page images and returns schema-validated JSON
for question extraction, answer-region detection, question-to-answer mapping,
and grading. The FastAPI backend is the only component that reads
`GEMINI_API_KEY`; the browser never receives it. No API key is committed to this
repository, so every person running the project must supply their own key.

## API endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Service and model configuration health |
| `POST` | `/api/extract/questions` | Extract questions from one rendered page |
| `POST` | `/api/extract/answers` | Locate and map answers on one rendered page |
| `POST` | `/api/grade` | Grade all mapped answers |

## Assumptions and limitations

- Extraction accuracy depends on scan quality, handwriting, and visible question
  labels.
- Grading is AI-assisted and should be reviewed by a teacher.
- Documents and results are held only for the current browser/request flow; there
  is no database or persistent assessment history.
- The workflow accepts one question paper and one student's answer sheet per run.
- Unmatched handwriting is preserved for review rather than forced onto a weak
  question match.
- The demo has no authentication, rate limiting, or teacher-side correction tool.
- Large or low-resolution documents may take longer to process and can reduce
  extraction or bounding-box accuracy.
