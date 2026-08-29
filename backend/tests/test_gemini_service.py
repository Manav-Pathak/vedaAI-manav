import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from google import genai
from google.genai.errors import APIError

from backend.config import Settings
from backend.gemini_service import GeminiAssessmentService
from backend.schemas import ExtractedQuestion, QuestionPageResponse


def make_settings(**overrides: object) -> Settings:
    values: dict[str, object] = {
        "gemini_api_key": "test-key",
        "gemini_model": "primary-model",
        "gemini_fallback_models": "fallback-model",
    }
    values.update(overrides)
    return Settings(_env_file=None, **values)


def test_model_candidates_are_ordered_and_deduplicated() -> None:
    settings = make_settings(
        gemini_model="primary-model",
        gemini_fallback_models="fallback-model, primary-model, second-fallback",
    )

    assert settings.gemini_models == [
        "primary-model",
        "fallback-model",
        "second-fallback",
    ]


def test_transient_api_error_uses_fallback_and_disables_afc(monkeypatch: pytest.MonkeyPatch) -> None:
    expected = QuestionPageResponse(
        questions=[
            ExtractedQuestion(
                id="1",
                printed_number="1.",
                text="What is 2 + 2?",
                order=1,
                max_marks=1,
                source_page=1,
            )
        ]
    )
    generate_content = AsyncMock(
        side_effect=[
            APIError(
                503,
                {
                    "error": {
                        "code": 503,
                        "message": "High demand",
                        "status": "UNAVAILABLE",
                    }
                },
            ),
            SimpleNamespace(parsed=expected, text=None),
        ]
    )
    fake_client = SimpleNamespace(
        aio=SimpleNamespace(models=SimpleNamespace(generate_content=generate_content))
    )
    monkeypatch.setattr(genai, "Client", lambda **_: fake_client)

    service = GeminiAssessmentService(make_settings())
    result = asyncio.run(service.extract_questions(b"image", "image/jpeg", 1))

    assert result == expected
    assert [call.kwargs["model"] for call in generate_content.await_args_list] == [
        "primary-model",
        "fallback-model",
    ]
    for call in generate_content.await_args_list:
        assert call.kwargs["config"].automatic_function_calling.disable is True
