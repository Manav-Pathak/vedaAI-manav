import json
from functools import lru_cache
from typing import Annotated

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from google.genai.errors import APIError

from backend.config import Settings, get_settings
from backend.gemini_service import GeminiAssessmentService
from backend.schemas import (
    AnswerPageResponse,
    GradeRequest,
    GradeResponse,
    HealthResponse,
    QuestionPageResponse,
)

settings = get_settings()

app = FastAPI(
    title="VedaAI Assessment Mapper API",
    version="0.1.0",
    description="Extracts questions, maps handwritten answer regions, and grades responses.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"] ,
)


@lru_cache
def get_service() -> GeminiAssessmentService:
    return GeminiAssessmentService(settings)


async def read_image(upload: UploadFile, current_settings: Settings) -> tuple[bytes, str]:
    mime_type = upload.content_type or ""
    if mime_type not in {"image/jpeg", "image/png", "image/webp"}:
        raise HTTPException(status_code=415, detail="Rendered page must be JPEG, PNG, or WebP")
    payload = await upload.read()
    if not payload:
        raise HTTPException(status_code=400, detail="Uploaded page is empty")
    max_bytes = current_settings.max_upload_mb * 1024 * 1024
    if len(payload) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"Rendered page exceeds the {current_settings.max_upload_mb}MB limit",
        )
    return payload, mime_type


def translate_ai_error(exc: Exception) -> HTTPException:
    if isinstance(exc, RuntimeError) and "GEMINI_API_KEY" in str(exc):
        return HTTPException(status_code=503, detail=str(exc))
    if isinstance(exc, APIError):
        if exc.code == 429:
            return HTTPException(
                status_code=429,
                detail="Gemini rate limit reached. Please wait a moment and try again.",
            )
        if exc.code in {408, 500, 502, 503, 504}:
            return HTTPException(
                status_code=503,
                detail="Gemini is temporarily unavailable. Please try again shortly.",
            )
        if exc.code == 404:
            return HTTPException(
                status_code=503,
                detail="The configured Gemini model is unavailable. Check GEMINI_MODEL.",
            )
        return HTTPException(status_code=502, detail=f"Gemini API error: {exc.message}")
    return HTTPException(status_code=502, detail=f"AI processing failed: {exc}")


@app.get("/api/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(
        gemini_configured=bool(settings.gemini_api_key),
        model=settings.gemini_model,
    )


@app.post("/api/extract/questions", response_model=QuestionPageResponse)
async def extract_questions(
    page: Annotated[UploadFile, File()],
    page_number: Annotated[int, Form(ge=1)],
) -> QuestionPageResponse:
    image_bytes, mime_type = await read_image(page, settings)
    try:
        return await get_service().extract_questions(image_bytes, mime_type, page_number)
    except HTTPException:
        raise
    except Exception as exc:
        raise translate_ai_error(exc) from exc


@app.post("/api/extract/answers", response_model=AnswerPageResponse)
async def extract_answers(
    page: Annotated[UploadFile, File()],
    page_number: Annotated[int, Form(ge=1)],
    questions_json: Annotated[str, Form()],
    previous_page_context: Annotated[str, Form()] = "",
) -> AnswerPageResponse:
    image_bytes, mime_type = await read_image(page, settings)
    try:
        parsed = json.loads(questions_json)
        if not isinstance(parsed, list) or not parsed:
            raise ValueError
    except (json.JSONDecodeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail="questions_json must be a non-empty JSON list") from exc

    try:
        return await get_service().analyze_answer_page(
            image_bytes,
            mime_type,
            page_number,
            questions_json,
            previous_page_context,
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise translate_ai_error(exc) from exc


@app.post("/api/grade", response_model=GradeResponse)
async def grade(request: GradeRequest) -> GradeResponse:
    if not request.questions:
        raise HTTPException(status_code=422, detail="At least one question is required")
    try:
        return await get_service().grade(request)
    except HTTPException:
        raise
    except Exception as exc:
        raise translate_ai_error(exc) from exc
