from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="XPERT_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    environment: Literal["development", "test", "production"] = "development"
    session_code_ttl_seconds: int = Field(default=600, ge=1, le=86_400)
    session_code_max_attempts: int = Field(default=5, ge=1, le=100)
