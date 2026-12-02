"""HTTP endpoints for the AI assistant."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel, ConfigDict, Field

from xpert_backend.services.assistant import (
    AssistantConfigurationError,
    ChatMessage,
    ProviderConnectionError,
    ProviderTimeout,
    ProviderUnavailable,
    create_provider,
    load_settings,
)
from xpert_backend.services.assistant_prompt import DEMO_ANSWER, build_system_prompt
from xpert_backend.services.daily_question_limit import QuestionLimitStorageError

router = APIRouter(prefix="/assistant", tags=["assistant"])
SoftwareId = Literal["word", "excel", "powerpoint", "teams", "outlook"]


class ConversationMessage(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class AssistantQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    question: str = Field(min_length=1, max_length=2000)
    history: list[ConversationMessage] = Field(default_factory=list, max_length=6)
    detectedSoftware: list[SoftwareId] = Field(default_factory=list, max_length=5)


class AssistantAnswer(BaseModel):
    answer: str
    mode: Literal["live", "demo"]


class AssistantStatus(BaseModel):
    mode: Literal["live", "demo"]
    provider: Literal["mistral", "anthropic", "openai"] | None


def _configuration_error() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={
            "code": "provider_unavailable",
            "message": "Le service d’IA n’est pas configuré correctement.",
        },
    )


@router.get("/status", response_model=AssistantStatus)
async def assistant_status() -> AssistantStatus:
    try:
        settings = load_settings()
    except AssistantConfigurationError as error:
        raise _configuration_error() from error
    return AssistantStatus(
        mode="demo" if settings.is_demo else "live",
        provider=settings.provider,
    )


@router.post("/ask", response_model=AssistantAnswer)
async def ask_assistant(payload: AssistantQuestion, request: Request) -> AssistantAnswer:
    limiter = request.app.state.assistant_daily_limiter
    try:
        question_allowed = await limiter.consume()
    except QuestionLimitStorageError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "limit_unavailable",
                "message": "La limite quotidienne n’a pas pu être vérifiée. Aucune question n’a été envoyée.",
            },
        ) from error
    if not question_allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "code": "daily_limit",
                "message": "La limite quotidienne de questions est atteinte. Réessayez demain.",
            },
        )

    try:
        settings = load_settings()
    except AssistantConfigurationError as error:
        raise _configuration_error() from error

    if settings.is_demo:
        return AssistantAnswer(answer=DEMO_ANSWER, mode="demo")

    try:
        provider = create_provider(settings)
        messages = [
            ChatMessage(role=message.role, content=message.content) for message in payload.history
        ]
        messages.append(ChatMessage(role="user", content=payload.question))
        answer = await provider.complete(build_system_prompt(payload.detectedSoftware), messages)
    except ProviderTimeout as error:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail={
                "code": "timeout",
                "message": "Le service d’IA a mis trop de temps à répondre. Réessayez.",
            },
        ) from error
    except ProviderConnectionError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "no_connection",
                "message": "Aucune connexion au service d’IA. Vérifiez votre connexion Internet.",
            },
        ) from error
    except (ProviderUnavailable, AssistantConfigurationError) as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "provider_unavailable",
                "message": "Le service d’IA est momentanément indisponible. Réessayez plus tard.",
            },
        ) from error

    return AssistantAnswer(answer=answer, mode="live")
