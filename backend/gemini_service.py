import json
import logging
from collections.abc import Sequence
from typing import TypeVar

from google import genai
from google.genai import types
from google.genai.errors import APIError
from pydantic import BaseModel

from backend.config import Settings
from backend.schemas import (
    AnswerPageResponse,
    GradeRequest,
    GradeResponse,
    QuestionPageResponse,
)

ResponseModel = TypeVar("ResponseModel", bound=BaseModel)
logger = logging.getLogger(__name__)

RETRYABLE_GEMINI_STATUS_CODES = {408, 429, 500, 502, 503, 504}


class GeminiAssessmentService:
    def __init__(self, settings: Settings) -> None:
        if not settings.gemini_api_key:
            raise RuntimeError("GEMINI_API_KEY is not configured")
        self.models = settings.gemini_models
        self.client = genai.Client(
            api_key=settings.gemini_api_key,
            http_options=types.HttpOptions(
                timeout=settings.gemini_request_timeout_seconds * 1000,
                # We handle transient failures by moving to a fallback model. SDK-level
                # retries can otherwise outlive a reverse proxy's request timeout.
                retry_options=types.HttpRetryOptions(attempts=1),
            ),
        )

    async def _generate_structured(
        self,
        prompt: str,
        response_model: type[ResponseModel],
        media: Sequence[types.Part] | None = None,
    ) -> ResponseModel:
        contents: list[str | types.Part] = [prompt]
        if media:
            contents.extend(media)

        last_error: APIError | None = None
        for index, model in enumerate(self.models):
            try:
                response = await self.client.aio.models.generate_content(
                    model=model,
                    contents=contents,
                    config=types.GenerateContentConfig(
                        temperature=0.1,
                        response_mime_type="application/json",
                        response_schema=response_model,
                        # No tools are used here. Disabling AFC avoids the misleading SDK
                        # warning and sends this as a single structured-output request.
                        automatic_function_calling=types.AutomaticFunctionCallingConfig(
                            disable=True
                        ),
                    ),
                )
                break
            except APIError as exc:
                last_error = exc
                has_fallback = index + 1 < len(self.models)
                if exc.code not in RETRYABLE_GEMINI_STATUS_CODES or not has_fallback:
                    raise
                logger.warning(
                    "Gemini model %s failed with status %s; trying fallback %s",
                    model,
                    exc.code,
                    self.models[index + 1],
                )
        else:
            if last_error is not None:
                raise last_error
            raise RuntimeError("No Gemini model is configured")

        if response.parsed is not None:
            if isinstance(response.parsed, response_model):
                return response.parsed
            return response_model.model_validate(response.parsed)
        if not response.text:
            raise RuntimeError("Gemini returned an empty response")
        return response_model.model_validate_json(response.text)

    async def extract_questions(
        self, image_bytes: bytes, mime_type: str, page_number: int
    ) -> QuestionPageResponse:
        prompt = f"""
You are extracting the printed structure of a school question paper.
This image is question-paper page {page_number}.

Return every assessable question visible on this page in strict visual reading order.

Rules:
- Preserve the original printed number exactly in `printed_number`.
- Create a stable compact `id` such as `1`, `4(b)`, or `11(a)(ii)`.
- Treat every labelled sub-part as a separate question. Never combine 11(a) and 11(b).
- When a common stem applies to several sub-parts, include enough of that stem in each sub-part's
  text for it to make sense independently.
- Include instructions essential to answering the question, but exclude exam headers, student
  details, page numbers, section titles, and general directions.
- Extract maximum marks only when printed or unambiguous; otherwise return null.
- Set `source_page` to {page_number}.
- Number `order` from 1 for this page. The caller will form the final cross-page order.
- If a question begins on this page but visibly continues, transcribe all visible content.
- Do not answer or grade any question.
""".strip()
        part = types.Part.from_bytes(data=image_bytes, mime_type=mime_type)
        return await self._generate_structured(prompt, QuestionPageResponse, [part])

    async def analyze_answer_page(
        self,
        image_bytes: bytes,
        mime_type: str,
        page_number: int,
        questions_json: str,
        previous_page_context: str,
    ) -> AnswerPageResponse:
        prompt = f"""
You are mapping handwritten student answers to a known question paper.
This is answer-sheet page {page_number}.

KNOWN QUESTIONS (IDs must be copied exactly):
{questions_json}

PREVIOUS PAGE CONTEXT:
{previous_page_context or "No previous page context."}

Detect every distinct handwritten answer block on this page and return its mapping and exact
image region. Answers may be written out of order.

Rules:
- `question_id` must exactly equal a known question ID, or null when no reliable match exists.
- Use both the student's written label and semantic content. Do not force a weak match.
- If writing clearly continues an answer from the previous page, map it to that question and set
  `continuation_from_previous_page` true.
- An answer can have several separate regions on the same page (for example text plus a diagram).
- Return one tight normalized box per contiguous region. Coordinates are integers on a 0..1000
  scale in `[ymin, xmin, ymax, xmax]` meaning top, left, bottom, right.
- Boxes must enclose only the student's relevant handwriting/diagram. Exclude page margins,
  printed headers, unrelated working, and large empty areas.
- Transcribe faithfully. Use `[illegible]` instead of inventing words.
- Ignore blank ruled areas and crossed-out writing that was clearly replaced.
- If two unrelated unmatched blocks exist, return them as separate answers with null IDs.
- Do not invent an answer for a question that is absent from this page.
""".strip()
        part = types.Part.from_bytes(data=image_bytes, mime_type=mime_type)
        return await self._generate_structured(prompt, AnswerPageResponse, [part])

    async def grade(self, request: GradeRequest) -> GradeResponse:
        payload = json.dumps(request.model_dump(mode="json"), ensure_ascii=False)
        prompt = f"""
Grade one student's extracted answers conservatively.

DATA:
{payload}

Rules:
- Return exactly one result for every question in the supplied order.
- Match only by exact `question_id`.
- An absent answer is `unanswered`, receives 0, and has concise feedback.
- If max_marks is missing, use 1 as max_marks and state the assumption briefly in feedback.
- Award a score between 0 and max_marks. Half marks are allowed.
- Use `needs_review` when illegible text or missing context prevents reliable grading.
- Keep feedback to one useful sentence and expected_answer to one or two concise sentences.
- Do not reward irrelevant content merely because it contains related keywords.
""".strip()
        return await self._generate_structured(prompt, GradeResponse)
