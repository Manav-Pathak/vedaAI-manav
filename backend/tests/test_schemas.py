import pytest
from pydantic import ValidationError

from backend.schemas import BoundingBox, ExtractedQuestion


def test_bounding_box_accepts_normalized_region() -> None:
    box = BoundingBox(ymin=100, xmin=50, ymax=450, xmax=900)
    assert box.xmax == 900


def test_bounding_box_rejects_inverted_edges() -> None:
    with pytest.raises(ValidationError):
        BoundingBox(ymin=500, xmin=50, ymax=200, xmax=900)


def test_question_preserves_subpart_label() -> None:
    question = ExtractedQuestion(
        id="11(a)",
        printed_number="11 (a)",
        text="Explain transpiration.",
        order=1,
        max_marks=5,
        source_page=2,
    )
    assert question.printed_number == "11 (a)"
