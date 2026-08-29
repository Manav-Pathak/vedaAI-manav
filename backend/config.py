from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    gemini_api_key: str = Field(default="")
    gemini_model: str = Field(default="gemini-3.6-flash")
    gemini_fallback_models: str = Field(default="gemini-3.5-flash")
    gemini_request_timeout_seconds: int = Field(default=25, ge=5, le=120)
    cors_origins: str = Field(default="http://localhost:5173,http://localhost:4173")
    max_upload_mb: int = Field(default=8, ge=1, le=20)

    @property
    def allowed_origins(self) -> list[str]:
        origins = [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]
        return origins or ["http://localhost:5173"]

    @property
    def gemini_models(self) -> list[str]:
        models = [
            self.gemini_model,
            *(model.strip() for model in self.gemini_fallback_models.split(",")),
        ]
        return list(dict.fromkeys(model for model in models if model))


@lru_cache
def get_settings() -> Settings:
    return Settings()
