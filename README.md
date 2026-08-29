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
| Hosting | Vercel + Render | Static frontend and Python API |

## How it is implemented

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

## Local development

### Prerequisites

- Python 3.12+
- [uv](https://docs.astral.sh/uv/)
- Node.js 20+
- A Google AI Studio API key

### 1. Configure and start the backend

Copy `.env.example` to `.env`, then replace the placeholder API key with your own:

```env
GEMINI_API_KEY=your_google_ai_studio_key
```

Install and run:

```bash
uv sync --frozen
uv run python main.py
```

The API is available at `http://localhost:8000`; interactive documentation is at
`http://localhost:8000/docs`.

### 2. Start the frontend

In another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. During local development, Vite proxies `/api/*` to
`http://localhost:8000`, so `VITE_API_BASE_URL` can remain unset.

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
| `VITE_API_BASE_URL` | empty | Public Render backend URL, without a trailing slash |

The frontend's 30 MB limit applies to each selected source upload. The backend's
8 MB limit applies to each compressed page rendered from that source document.

## Recommended deployment

Use two native services rather than Docker Compose:

- **Render Web Service:** FastAPI backend
- **Vercel Project:** Vite frontend

Docker Compose is useful for running multiple containers together on one machine.
This project has only a static frontend and one API, with no database or worker,
so Compose would add another deployment layer without simplifying Vercel or
Render.

### Step 1: Push the repository to GitHub

Commit the source code and push the repository. Do not commit `.env` files. They
are already ignored by Git.

### Step 2: Deploy the backend on Render

1. Sign in to Render and choose **New → Blueprint**.
2. Connect the GitHub repository.
3. Render detects the root `render.yaml` and creates
   `vedaai-assessment-api`.
4. When prompted for environment variables, set:
   - `GEMINI_API_KEY` to your own Google AI Studio key.
   - `CORS_ORIGINS` to `http://localhost:5173` temporarily.
5. Deploy the Blueprint and wait for the service to become live.
6. Copy its public URL, for example
   `https://vedaai-assessment-api.onrender.com`.
7. Verify `https://YOUR-RENDER-URL/api/health` returns an `ok` response.

The Blueprint runs:

```bash
uv sync --frozen --no-dev
uv run --no-dev uvicorn backend.app:app --host 0.0.0.0 --port $PORT
```

### Step 3: Deploy the frontend on Vercel

1. Sign in to Vercel and choose **Add New → Project**.
2. Import the same GitHub repository.
3. Set **Root Directory** to `frontend`.
4. Vercel should detect Vite. The committed `frontend/vercel.json` uses:
   - Build command: `npm run build`
   - Output directory: `dist`
5. Add this environment variable for Production, Preview, and Development:

   ```env
   VITE_API_BASE_URL=https://YOUR-RENDER-URL
   ```

6. Deploy and copy the production Vercel URL.

`VITE_*` values are embedded during the frontend build. If the backend URL is
changed later, update the variable and redeploy the frontend.

### Step 4: Allow the deployed frontend in Render

1. Open the Render service's **Environment** settings.
2. Change `CORS_ORIGINS` to the exact Vercel production origin, without a trailing
   slash. Multiple origins can be comma-separated:

   ```env
   CORS_ORIGINS=https://your-project.vercel.app,http://localhost:5173
   ```

3. Save the setting and allow Render to restart the service.
4. Open the Vercel URL and complete one question-paper/answer-sheet test.

## Gemini API-key assumption

No Gemini key is included in this repository. Anyone cloning or deploying the
project must provide their own `GEMINI_API_KEY` in `.env` locally or in Render's
environment settings.

The public Vercel frontend never receives the Gemini key; browser requests go to
the FastAPI backend, which calls Gemini. Consequently, the submitted live URL
uses the deployer's Render key, while reviewers running their own copy use their
own key. Because this assignment intentionally has no authentication, a public
deployment can consume the deployer's Gemini quota and should be treated as a
demo rather than a production service.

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
- Unmatched handwriting is preserved for review rather than forced onto a weak
  question match.
- Render instances on entry-level plans can take time to wake after inactivity,
  so the first request may be slower.
