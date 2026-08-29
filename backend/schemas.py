from typing import Literal

from pydantic import BaseModel, Field, model_validator


class BoundingBox(BaseModel):
    ymin: int = Field(ge=0, le=1000)
    xmin: int = Field(ge=0, le=1000)
    ymax: int = Field(ge=0, le=1000)
    xmax: int = Field(ge=0, le=1000)

    @model_validator(mode="after")
    def validate_edges(self) -> "BoundingBox":
        if self.ymax <= self.ymin or self.xmax <= self.xmin:
            raise ValueError("Bounding box maximums must be greater than minimums")
        return self


class ExtractedQuestion(BaseModel):
    id: str = Field(description="Stable ID preserving printed numbering, such as 11(a)")
    printed_number: str = Field(description="Question label exactly as printed")
    text: str
    order: int = Field(ge=1)
    max_marks: float | None = Field(default=None, ge=0)
    source_page: int = Field(ge=1)


class QuestionPageResponse(BaseModel):
    questions: list[ExtractedQuestion]


class DetectedAnswer(BaseModel):
    question_id: str | None = Field(
        default=None,
        description="Exact known question ID, or null when the answer cannot be matched",
    )
    written_label: str | None = Field(
        default=None, description="Question label written by the student, if visible"
    )
    transcript: str = Field(description="Faithful transcription; use [illegible] where necessary")
    regions: list[BoundingBox] = Field(min_length=1)
    mapping_reason: str = Field(description="Short reason for the selected mapping")
    mapping_confidence: float = Field(ge=0, le=1)
    continuation_from_previous_page: bool = False


class AnswerPageResponse(BaseModel):
    answers: list[DetectedAnswer]


class GradeInputQuestion(BaseModel):
    id: str
    text: str
    max_marks: float | None = None


class GradeInputAnswer(BaseModel):
    question_id: str
    transcript: str


class GradeRequest(BaseModel):
    questions: list[GradeInputQuestion]
    answers: list[GradeInputAnswer]


class GradeResult(BaseModel):
    question_id: str
    status: Literal["correct", "partial", "incorrect", "unanswered", "needs_review"]
    score: float = Field(ge=0)
    max_marks: float = Field(ge=0)
    feedback: str
    expected_answer: str


class GradeResponse(BaseModel):
    results: list[GradeResult]


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    gemini_configured: bool
    model: str
