"""Anonymous feedback submission endpoint."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, HTTPException, Request, status
from psycopg import Error as PsycopgError
from psycopg_pool import AsyncConnectionPool, PoolTimeout
from pydantic import BaseModel, ConfigDict, Field

router = APIRouter(tags=["feedback"])
FeedbackScreen = Literal[
    "home",
    "documents",
    "meetings",
    "timezones",
    "computer",
    "guides",
    "assistant",
    "security",
    "settings",
    "help",
    "onboarding",
]


class FeedbackSubmission(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    rating: Literal["positive", "neutral", "negative"]
    comment: str = Field(max_length=2000)
    screen: FeedbackScreen
    app_version: str = Field(min_length=1, max_length=80)
    consent: bool


class FeedbackReceipt(BaseModel):
    status: Literal["received"]


def _consent_required() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail={
            "code": "consent_required",
            "message": "Votre avis n’a pas été enregistré. Vous devez consentir explicitement à son envoi.",
        },
    )


@router.post("/feedback", response_model=FeedbackReceipt, status_code=status.HTTP_201_CREATED)
async def submit_feedback(payload: FeedbackSubmission, request: Request) -> FeedbackReceipt:
    if not payload.consent:
        raise _consent_required()

    pool: AsyncConnectionPool | None = request.app.state.feedback_pool
    if pool is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "feedback_unavailable",
                "message": "L’enregistrement en ligne des avis n’est pas encore disponible. Aucun avis n’a été transmis.",
            },
        )

    consented_at = datetime.now(UTC)
    try:
        async with pool.connection() as connection:
            await connection.execute(
                """
                INSERT INTO xpert_feedback (
                    rating, comment, screen, app_version, created_at, consented_at
                )
                VALUES (%s, %s, %s, %s, %s, %s)
                """,
                (
                    payload.rating,
                    payload.comment,
                    payload.screen,
                    payload.app_version,
                    consented_at,
                    consented_at,
                ),
            )
            await connection.commit()
    except (PsycopgError, PoolTimeout) as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "feedback_storage_unavailable",
                "message": "L’avis n’a pas pu être enregistré en ligne. Réessayez plus tard.",
            },
        ) from error

    return FeedbackReceipt(status="received")
