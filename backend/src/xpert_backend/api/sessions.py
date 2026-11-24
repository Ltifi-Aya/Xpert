from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, Response, status
from pydantic import BaseModel, ConfigDict, Field

from xpert_backend.services.session_codes import (
    AttemptLimitExceeded,
    InvalidSessionCode,
    SessionCodeStore,
    SessionStoreFull,
)

router = APIRouter(prefix="/api/v1/sessions", tags=["sessions"])


class SessionCreatedResponse(BaseModel):
    session_id: UUID
    code: str = Field(pattern=r"^\d{6}$")
    expires_at: datetime


class SessionClaimRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(pattern=r"^\d{6}$")


class SessionClaimResponse(BaseModel):
    session_id: UUID
    status: Literal["claimed"] = "claimed"


def _session_code_store(request: Request) -> SessionCodeStore:
    return request.app.state.session_code_store


@router.post("", response_model=SessionCreatedResponse, status_code=status.HTTP_201_CREATED)
def create_session(request: Request, response: Response) -> SessionCreatedResponse:
    response.headers["Cache-Control"] = "no-store"
    try:
        issued = _session_code_store(request).issue()
    except SessionStoreFull as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Le service ne peut pas créer de nouvelle session pour le moment.",
        ) from error

    return SessionCreatedResponse(
        session_id=issued.session_id,
        code=issued.code,
        expires_at=issued.expires_at,
    )


@router.post("/claim", response_model=SessionClaimResponse)
def claim_session(
    payload: SessionClaimRequest, request: Request, response: Response
) -> SessionClaimResponse:
    response.headers["Cache-Control"] = "no-store"
    client_key = request.client.host if request.client is not None else "unknown"
    try:
        session_id = _session_code_store(request).claim(payload.code, client_key)
    except AttemptLimitExceeded as error:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Trop de tentatives. Réessayez après le délai indiqué.",
            headers={"Retry-After": str(error.retry_after_seconds)},
        ) from error
    except InvalidSessionCode as error:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Code invalide ou expiré.",
        ) from error

    return SessionClaimResponse(session_id=session_id)
