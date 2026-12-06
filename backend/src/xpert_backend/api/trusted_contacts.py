"""Authentication, pairing, and live help requests for trusted contacts."""

from __future__ import annotations

import asyncio
import json
import re
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    Header,
    HTTPException,
    Request,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import case, func, select, update
from sqlalchemy.dialects.postgresql import insert as postgresql_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from xpert_backend.models import (
    AssistedDevice,
    CaregiverAccount,
    CaregiverSession,
    DeviceCredential,
    HelpRequest,
    Invitation,
    LoginAttempt,
    TrustedContact,
    utc_now,
)
from xpert_backend.services.trusted_contacts_database import get_database_session
from xpert_backend.services.trusted_contacts_security import (
    digest_secret,
    dummy_password_hash,
    hash_password,
    new_bearer_token,
    new_invitation_code,
    verify_password,
)

router = APIRouter(prefix="/trusted", tags=["trusted contacts"])
DatabaseSession = Annotated[AsyncSession, Depends(get_database_session)]
Authorization = Annotated[str | None, Header()]

SESSION_TTL = timedelta(hours=12)
INVITATION_TTL = timedelta(hours=24)
HELP_REQUEST_TTL = timedelta(minutes=10)
LOGIN_WINDOW = timedelta(minutes=15)
LOGIN_LOCKOUT = timedelta(minutes=15)
MAX_LOGIN_FAILURES = 5
MAX_PAIRING_FAILURES = 5
MAX_HELP_REQUESTS_PER_HOUR = 5
MAX_SOCKET_MESSAGE_BYTES = 4096
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
GENERIC_LOGIN_ERROR = {
    "code": "invalid_credentials",
    "message": "E-mail ou mot de passe incorrect. Vérifiez vos identifiants et réessayez.",
}
INVALID_INVITATION_ERROR = {
    "code": "invalid_invitation",
    "message": "Ce code d’invitation est invalide, expiré ou déjà utilisé.",
}


def _failure(
    code: str,
    message: str,
    http_status: int = status.HTTP_400_BAD_REQUEST,
) -> HTTPException:
    return HTTPException(status_code=http_status, detail={"code": code, "message": message})


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


def _normalise_email(value: str) -> str:
    return value.strip().lower()


def _login_attempt_id(email: str, address: str) -> str:
    return digest_secret(f"{email}\0{address}")


def _pairing_attempt_id(address: str) -> str:
    return digest_secret(f"pair\0{address}")


async def _receive_socket_json(websocket: WebSocket) -> Any:
    raw = await websocket.receive_text()
    if len(raw.encode("utf-8")) > MAX_SOCKET_MESSAGE_BYTES:
        raise ValueError("The WebSocket message exceeds the configured limit.")
    try:
        return json.loads(raw)
    except json.JSONDecodeError as error:
        raise ValueError("The WebSocket message is not valid JSON.") from error


async def _increment_attempt(
    session: AsyncSession,
    attempt_id: str,
    now: datetime,
    max_failures: int = MAX_LOGIN_FAILURES,
) -> LoginAttempt:
    dialect = session.get_bind().dialect.name
    insert_statement = (
        postgresql_insert(LoginAttempt) if dialect == "postgresql" else sqlite_insert(LoginAttempt)
    )
    expired_window = LoginAttempt.window_started_at <= now - LOGIN_WINDOW
    statement = insert_statement.values(
        id=attempt_id,
        attempt_count=1,
        window_started_at=now,
        locked_until=None,
    )
    statement = statement.on_conflict_do_update(
        index_elements=[LoginAttempt.id],
        set_={
            "attempt_count": case((expired_window, 1), else_=LoginAttempt.attempt_count + 1),
            "window_started_at": case(
                (expired_window, now),
                else_=LoginAttempt.window_started_at,
            ),
            "locked_until": case(
                (expired_window, None),
                (
                    LoginAttempt.attempt_count >= max_failures - 1,
                    now + LOGIN_LOCKOUT,
                ),
                else_=LoginAttempt.locked_until,
            ),
        },
    )
    await session.execute(statement)
    result = await session.scalar(
        select(LoginAttempt)
        .where(LoginAttempt.id == attempt_id)
        .execution_options(populate_existing=True)
    )
    if result is None:
        raise RuntimeError("The authentication attempt counter was not persisted.")
    return result


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=12, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        normalized = _normalise_email(value)
        if not EMAIL_PATTERN.fullmatch(normalized):
            raise ValueError("Saisissez une adresse e-mail valide.")
        return normalized


class SessionResponse(BaseModel):
    token: str
    expiresAt: datetime
    email: str


class InvitationResponse(BaseModel):
    id: UUID
    code: str
    expiresAt: datetime


class PairRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=10, max_length=64)
    deviceLabel: str = Field(default="Cet appareil", min_length=1, max_length=80)

    @field_validator("deviceLabel")
    @classmethod
    def normalize_device_label(cls, value: str) -> str:
        label = " ".join(value.split())
        if not label:
            raise ValueError("Donnez un nom à cet appareil.")
        return label


class ContactResponse(BaseModel):
    id: UUID
    email: str
    createdAt: datetime


class HelpRequestResponse(BaseModel):
    id: UUID
    expiresAt: datetime


class SessionCodeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(pattern=r"^[0-9]{6}$")


async def _account_for_token(
    authorization: str | None,
    session: AsyncSession,
) -> CaregiverAccount:
    token = _bearer_value(authorization)
    caregiver_session = await session.scalar(
        select(CaregiverSession).where(CaregiverSession.token_digest == digest_secret(token))
    )
    now = utc_now()
    if (
        caregiver_session is None
        or caregiver_session.revoked_at is not None
        or _utc(caregiver_session.expires_at) <= now
    ):
        raise _failure(
            "session_expired",
            "Votre session a expiré. Connectez-vous de nouveau.",
            status.HTTP_401_UNAUTHORIZED,
        )
    account = await session.get(CaregiverAccount, caregiver_session.caregiver_id)
    if account is None:
        raise _failure(
            "session_expired",
            "Votre session a expiré. Connectez-vous de nouveau.",
            status.HTTP_401_UNAUTHORIZED,
        )
    return account


def _bearer_value(authorization: str | None) -> str:
    if authorization is None:
        raise _failure(
            "authentication_required",
            "Connectez-vous pour continuer.",
            status.HTTP_401_UNAUTHORIZED,
        )
    scheme, separator, token = authorization.partition(" ")
    if not separator or scheme.lower() != "bearer" or not token.strip():
        raise _failure(
            "authentication_required",
            "Connectez-vous pour continuer.",
            status.HTTP_401_UNAUTHORIZED,
        )
    return token.strip()


async def require_caregiver(
    session: DatabaseSession,
    authorization: Authorization,
) -> CaregiverAccount:
    return await _account_for_token(authorization, session)


async def require_device(
    session: DatabaseSession,
    authorization: Authorization,
) -> DeviceCredential:
    token = _bearer_value(authorization)
    credential = await session.scalar(
        select(DeviceCredential).where(DeviceCredential.token_digest == digest_secret(token))
    )
    device = await session.get(AssistedDevice, credential.device_id) if credential else None
    if (
        credential is None
        or credential.revoked_at is not None
        or device is None
        or device.revoked_at is not None
    ):
        raise _failure(
            "device_revoked",
            "Cet appareil n’est plus autorisé. Ajoutez-le de nouveau avec un code d’invitation.",
            status.HTTP_401_UNAUTHORIZED,
        )
    return credential


Caregiver = Annotated[CaregiverAccount, Depends(require_caregiver)]
AssistedDeviceCredential = Annotated[DeviceCredential, Depends(require_device)]


@router.post("/auth/register", response_model=SessionResponse, status_code=201)
async def register_account(
    payload: Credentials,
    request: Request,
    session: DatabaseSession,
) -> SessionResponse:
    now = utc_now()
    client_address = request.client.host if request.client is not None else "unknown"
    registration_attempt_id = digest_secret(f"register\0{client_address}")
    attempt = await session.get(LoginAttempt, registration_attempt_id)
    if (
        attempt is not None
        and attempt.locked_until is not None
        and _utc(attempt.locked_until) > now
    ):
        raise _failure(
            "registration_limit",
            "Trop de demandes de création de compte. Réessayez dans 15 minutes.",
            status.HTTP_429_TOO_MANY_REQUESTS,
        )
    await _increment_attempt(session, registration_attempt_id, now)
    await session.commit()

    token = new_bearer_token()
    account = CaregiverAccount(
        email=payload.email,
        password_hash=hash_password(payload.password),
    )
    session.add(account)
    try:
        await session.flush()
        session.add(
            CaregiverSession(
                caregiver_id=account.id,
                token_digest=digest_secret(token),
                expires_at=now + SESSION_TTL,
            )
        )
        await session.commit()
    except IntegrityError as error:
        await session.rollback()
        raise _failure(
            "account_exists",
            "Un compte utilise déjà cette adresse e-mail.",
            status.HTTP_409_CONFLICT,
        ) from error
    return SessionResponse(token=token, expiresAt=now + SESSION_TTL, email=account.email)


@router.post("/auth/login", response_model=SessionResponse)
async def login_account(
    payload: Credentials,
    request: Request,
    session: DatabaseSession,
) -> SessionResponse:
    now = utc_now()
    client_address = request.client.host if request.client is not None else "unknown"
    attempt_id = _login_attempt_id(payload.email, client_address)
    attempt = await session.get(LoginAttempt, attempt_id)
    locked = (
        attempt is not None
        and attempt.locked_until is not None
        and _utc(attempt.locked_until) > now
    )
    account = await session.scalar(
        select(CaregiverAccount).where(CaregiverAccount.email == payload.email)
    )
    password_hash = account.password_hash if account is not None else dummy_password_hash()
    password_valid = verify_password(password_hash, payload.password)

    if locked or account is None or not password_valid:
        if not locked:
            await _increment_attempt(session, attempt_id, now)
            await session.commit()
        else:
            await session.rollback()
        raise _failure(
            GENERIC_LOGIN_ERROR["code"],
            GENERIC_LOGIN_ERROR["message"],
            status.HTTP_401_UNAUTHORIZED,
        )

    await session.execute(LoginAttempt.__table__.delete().where(LoginAttempt.id == attempt_id))
    token = new_bearer_token()
    session.add(
        CaregiverSession(
            caregiver_id=account.id,
            token_digest=digest_secret(token),
            expires_at=now + SESSION_TTL,
        )
    )
    await session.commit()
    return SessionResponse(token=token, expiresAt=now + SESSION_TTL, email=account.email)


@router.post("/auth/logout", status_code=204)
async def logout_account(
    session: DatabaseSession,
    authorization: Authorization,
) -> None:
    token = _bearer_value(authorization)
    caregiver_session = await session.scalar(
        select(CaregiverSession).where(CaregiverSession.token_digest == digest_secret(token))
    )
    if caregiver_session is not None and caregiver_session.revoked_at is None:
        caregiver_session.revoked_at = utc_now()
        await session.commit()


@router.get("/auth/me")
async def current_account(
    account: Caregiver,
) -> dict[str, str]:
    return {"email": account.email}


@router.post("/invitations", response_model=InvitationResponse, status_code=201)
async def create_invitation(
    account: Caregiver,
    session: DatabaseSession,
) -> InvitationResponse:
    code = new_invitation_code()
    expires_at = utc_now() + INVITATION_TTL
    invitation = Invitation(
        caregiver_id=account.id,
        code_digest=digest_secret(code),
        expires_at=expires_at,
    )
    session.add(invitation)
    await session.commit()
    return InvitationResponse(id=invitation.id, code=code, expiresAt=expires_at)


@router.post("/pair", status_code=201)
async def pair_device(
    payload: PairRequest,
    request: Request,
    session: DatabaseSession,
    authorization: Authorization = None,
) -> dict[str, Any]:
    client_address = request.client.host if request.client is not None else "unknown"
    attempt_id = _pairing_attempt_id(client_address)
    attempt = await session.get(LoginAttempt, attempt_id)
    now = utc_now()
    if attempt is not None and attempt.locked_until is not None and _utc(attempt.locked_until) > now:
        await session.rollback()
        raise _failure(
            "pairing_rate_limited",
            "Trop de codes d’invitation incorrects. Réessayez dans 15 minutes.",
            status.HTTP_429_TOO_MANY_REQUESTS,
        )
    invitation = await session.scalar(
        select(Invitation)
        .where(Invitation.code_digest == digest_secret(payload.code))
        .with_for_update()
    )
    if (
        invitation is None
        or invitation.consumed_at is not None
        or _utc(invitation.expires_at) <= now
    ):
        await _increment_attempt(session, attempt_id, now, MAX_PAIRING_FAILURES)
        await session.commit()
        raise _failure(
            INVALID_INVITATION_ERROR["code"],
            INVALID_INVITATION_ERROR["message"],
            status.HTTP_400_BAD_REQUEST,
        )
    caregiver = await session.get(CaregiverAccount, invitation.caregiver_id)
    if caregiver is None:
        raise _failure(
            INVALID_INVITATION_ERROR["code"],
            INVALID_INVITATION_ERROR["message"],
            status.HTTP_400_BAD_REQUEST,
        )

    device_token: str | None = None
    if authorization is None:
        device_token = new_bearer_token()
        device = AssistedDevice(label=payload.deviceLabel)
        session.add(device)
        await session.flush()
        session.add(DeviceCredential(device_id=device.id, token_digest=digest_secret(device_token)))
    else:
        raw_device_token = _bearer_value(authorization)
        credential = await session.scalar(
            select(DeviceCredential)
            .where(
                DeviceCredential.token_digest == digest_secret(raw_device_token),
                DeviceCredential.revoked_at.is_(None),
            )
            .with_for_update()
        )
        device = (
            await session.get(AssistedDevice, credential.device_id)
            if credential is not None
            else None
        )
        if credential is None or device is None or device.revoked_at is not None:
            raise _failure(
                "device_revoked",
                "Cet appareil n’est plus autorisé. Ajoutez-le de nouveau avec un code d’invitation.",
                status.HTTP_401_UNAUTHORIZED,
            )

    invitation.consumed_at = now
    await session.execute(LoginAttempt.__table__.delete().where(LoginAttempt.id == attempt_id))
    contact = await session.scalar(
        select(TrustedContact)
        .where(
            TrustedContact.caregiver_id == caregiver.id,
            TrustedContact.device_id == device.id,
        )
        .with_for_update()
    )
    if contact is None:
        contact = TrustedContact(caregiver_id=caregiver.id, device_id=device.id)
        session.add(contact)
    else:
        contact.removed_at = None
        contact.created_at = now
    try:
        await session.commit()
    except IntegrityError as error:
        await session.rollback()
        raise _failure(
            INVALID_INVITATION_ERROR["code"],
            INVALID_INVITATION_ERROR["message"],
            status.HTTP_400_BAD_REQUEST,
        ) from error
    return {
        "deviceToken": device_token,
        "contact": {
            "id": str(contact.id),
            "email": caregiver.email,
            "createdAt": contact.created_at,
        },
    }


@router.get("/contacts", response_model=list[ContactResponse])
async def list_device_contacts(
    credential: AssistedDeviceCredential,
    session: DatabaseSession,
) -> list[ContactResponse]:
    rows = await session.execute(
        select(TrustedContact, CaregiverAccount.email)
        .join(CaregiverAccount, CaregiverAccount.id == TrustedContact.caregiver_id)
        .where(
            TrustedContact.device_id == credential.device_id,
            TrustedContact.removed_at.is_(None),
        )
        .order_by(TrustedContact.created_at)
    )
    return [
        ContactResponse(id=contact.id, email=email, createdAt=contact.created_at)
        for contact, email in rows
    ]


@router.delete("/contacts/{contact_id}", status_code=204)
async def remove_device_contact(
    contact_id: UUID,
    credential: AssistedDeviceCredential,
    session: DatabaseSession,
) -> None:
    contact = await session.scalar(
        select(TrustedContact).where(
            TrustedContact.id == contact_id,
            TrustedContact.device_id == credential.device_id,
            TrustedContact.removed_at.is_(None),
        )
    )
    if contact is None:
        raise _failure(
            "contact_not_found",
            "Ce proche n’est plus dans votre liste.",
            status.HTTP_404_NOT_FOUND,
        )
    contact.removed_at = utc_now()
    await session.execute(
        update(HelpRequest)
        .where(
            HelpRequest.device_id == credential.device_id,
            HelpRequest.accepted_by_account_id == contact.caregiver_id,
            HelpRequest.state == "accepted",
        )
        .values(state="cancelled")
    )
    await session.commit()


@router.post("/device/revoke", status_code=204)
async def revoke_current_device(
    credential: AssistedDeviceCredential,
    session: DatabaseSession,
) -> None:
    now = utc_now()
    device = await session.get(AssistedDevice, credential.device_id)
    if device is not None:
        device.revoked_at = now
    await session.execute(
        update(DeviceCredential)
        .where(
            DeviceCredential.device_id == credential.device_id,
            DeviceCredential.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )
    await session.execute(
        update(HelpRequest)
        .where(
            HelpRequest.device_id == credential.device_id,
            HelpRequest.state.in_(("pending", "accepted")),
        )
        .values(state="cancelled")
    )
    await session.commit()


@router.post("/help-requests", response_model=HelpRequestResponse, status_code=201)
async def create_help_request(
    credential: AssistedDeviceCredential,
    session: DatabaseSession,
) -> HelpRequestResponse:
    now = utc_now()
    device = await session.scalar(
        select(AssistedDevice)
        .where(
            AssistedDevice.id == credential.device_id,
            AssistedDevice.revoked_at.is_(None),
        )
        .with_for_update()
    )
    if device is None:
        raise _failure(
            "device_revoked",
            "Cet appareil n’est plus autorisé. Ajoutez-le de nouveau avec un code d’invitation.",
            status.HTTP_401_UNAUTHORIZED,
        )
    active_contacts = await session.scalar(
        select(TrustedContact.id)
        .where(
            TrustedContact.device_id == credential.device_id,
            TrustedContact.removed_at.is_(None),
        )
        .limit(1)
    )
    if active_contacts is None:
        raise _failure(
            "no_trusted_contacts",
            "Ajoutez d’abord un proche dans « Mes proches ».",
            status.HTTP_409_CONFLICT,
        )
    await session.execute(
        update(HelpRequest)
        .where(
            HelpRequest.device_id == credential.device_id,
            HelpRequest.state == "pending",
            HelpRequest.expires_at <= now,
        )
        .values(state="expired")
    )
    active_request = await session.scalar(
        select(HelpRequest.id)
        .where(
            HelpRequest.device_id == credential.device_id,
            HelpRequest.state.in_(("pending", "accepted")),
            HelpRequest.expires_at > now,
        )
        .limit(1)
    )
    if active_request is not None:
        raise _failure(
            "request_already_active",
            "Une demande d’aide est déjà en cours.",
            status.HTTP_409_CONFLICT,
        )
    request_count = await session.scalar(
        select(func.count())
        .select_from(HelpRequest)
        .where(
            HelpRequest.device_id == credential.device_id,
            HelpRequest.created_at >= now - timedelta(hours=1),
        )
    )
    if request_count >= MAX_HELP_REQUESTS_PER_HOUR:
        raise _failure(
            "request_limit",
            "Vous avez atteint la limite de demandes d’aide. Réessayez dans une heure.",
            status.HTTP_429_TOO_MANY_REQUESTS,
        )
    help_request = HelpRequest(
        device_id=credential.device_id,
        expires_at=now + HELP_REQUEST_TTL,
    )
    session.add(help_request)
    await session.commit()
    return HelpRequestResponse(id=help_request.id, expiresAt=help_request.expires_at)


@router.post("/help-requests/{request_id}/session-code", status_code=204)
async def attach_session_code(
    request_id: UUID,
    payload: SessionCodeRequest,
    credential: AssistedDeviceCredential,
    session: DatabaseSession,
) -> None:
    help_request = await session.scalar(
        select(HelpRequest)
        .where(
            HelpRequest.id == request_id,
            HelpRequest.device_id == credential.device_id,
            HelpRequest.state == "accepted",
            HelpRequest.expires_at > utc_now(),
        )
        .with_for_update()
    )
    if help_request is None or help_request.session_code is not None:
        raise _failure(
            "request_unavailable",
            "La demande d’aide n’est plus disponible. Envoyez-en une nouvelle.",
            status.HTTP_409_CONFLICT,
        )
    help_request.session_code = payload.code
    await session.commit()


@router.post("/help-requests/{request_id}/cancel", status_code=204)
async def cancel_help_request(
    request_id: UUID,
    credential: AssistedDeviceCredential,
    session: DatabaseSession,
) -> None:
    help_request = await session.scalar(
        select(HelpRequest).where(
            HelpRequest.id == request_id,
            HelpRequest.device_id == credential.device_id,
            HelpRequest.state.in_(("pending", "accepted")),
        )
    )
    if help_request is not None:
        help_request.state = "cancelled"
        await session.commit()


@router.post("/help-requests/{request_id}/accept", status_code=202)
async def accept_help_request(
    request_id: UUID,
    account: Caregiver,
    session: DatabaseSession,
) -> dict[str, str]:
    help_request, error = await _accept_request(request_id, account.id, session)
    if error is not None or help_request is None:
        raise _failure(
            error or "request_unavailable",
            (
                "La demande a déjà été prise en charge ou a expiré."
                if error == "request_unavailable"
                else "Vous ne pouvez pas accéder à cette demande."
            ),
            status.HTTP_409_CONFLICT,
        )
    return {"requestId": str(help_request.id)}


async def _accept_request(
    request_id: UUID,
    caregiver_id: UUID,
    session: AsyncSession,
) -> tuple[HelpRequest | None, str | None]:
    now = utc_now()
    help_request = await session.scalar(select(HelpRequest).where(HelpRequest.id == request_id))
    if (
        help_request is None
        or help_request.state != "pending"
        or _utc(help_request.expires_at) <= now
    ):
        return None, "request_unavailable"
    contact = await session.scalar(
        select(TrustedContact.id).where(
            TrustedContact.caregiver_id == caregiver_id,
            TrustedContact.device_id == help_request.device_id,
            TrustedContact.removed_at.is_(None),
        )
    )
    if contact is None:
        return None, "not_authorized"
    active_relationship = (
        select(TrustedContact.id)
        .where(
            TrustedContact.caregiver_id == caregiver_id,
            TrustedContact.device_id == help_request.device_id,
            TrustedContact.removed_at.is_(None),
        )
        .exists()
    )
    result = await session.execute(
        update(HelpRequest)
        .where(
            HelpRequest.id == request_id,
            HelpRequest.state == "pending",
            HelpRequest.expires_at > now,
            active_relationship,
        )
        .values(state="accepted", accepted_by_account_id=caregiver_id)
        .returning(HelpRequest.id)
    )
    if result.scalar_one_or_none() is None:
        await session.rollback()
        return None, "request_unavailable"
    await session.commit()
    return help_request, None


def _valid_socket_origin(websocket: WebSocket) -> bool:
    origin = websocket.headers.get("origin")
    return origin is None or origin in {
        "file://",
        "null",
        "http://localhost",
        "http://127.0.0.1",
    }


@router.websocket("/ws")
async def trusted_contacts_socket(websocket: WebSocket) -> None:
    if not _valid_socket_origin(websocket):
        await websocket.close(code=1008)
        return
    await websocket.accept()
    sessions: async_sessionmaker[AsyncSession] | None = getattr(
        websocket.app.state, "trusted_contacts_sessions", None
    )
    if sessions is None:
        await websocket.send_json(
            {
                "type": "error",
                "code": "database_unavailable",
                "message": "Le service des proches n’est pas configuré. Réessayez plus tard.",
            }
        )
        await websocket.close(code=1011)
        return
    try:
        auth_message = await asyncio.wait_for(_receive_socket_json(websocket), timeout=5)
    except (TimeoutError, ValueError, WebSocketDisconnect):
        await websocket.close(code=1008)
        return
    if not isinstance(auth_message, dict):
        await websocket.close(code=1008)
        return

    role = auth_message.get("role")
    token = auth_message.get("token")
    if role not in {"caregiver", "device"} or not isinstance(token, str):
        await websocket.close(code=1008)
        return
    identity: UUID | None
    authentication_id: UUID | None
    async with sessions() as session:
        token_digest = digest_secret(token)
        if role == "caregiver":
            caregiver_session = await session.scalar(
                select(CaregiverSession).where(CaregiverSession.token_digest == token_digest)
            )
            authentication_id = caregiver_session.id if caregiver_session is not None else None
            identity = (
                caregiver_session.caregiver_id
                if caregiver_session is not None
                and caregiver_session.revoked_at is None
                and _utc(caregiver_session.expires_at) > utc_now()
                else None
            )
        else:
            device_credential = await session.scalar(
                select(DeviceCredential).where(DeviceCredential.token_digest == token_digest)
            )
            authentication_id = device_credential.id if device_credential is not None else None
            device = (
                await session.get(AssistedDevice, device_credential.device_id)
                if device_credential is not None
                else None
            )
            identity = (
                device_credential.device_id
                if device_credential is not None
                and device_credential.revoked_at is None
                and device is not None
                and device.revoked_at is None
                else None
            )
    if identity is None:
        await websocket.send_json(
            {
                "type": "error",
                "code": "authentication_required",
                "message": "Votre session a expiré. Connectez-vous de nouveau.",
            }
        )
        await websocket.close(code=1008)
        return
    await websocket.send_json({"type": "authenticated"})

    notified_requests: set[UUID] = set()
    last_request_states: dict[UUID, str] = {}
    accepted_requests: set[UUID] = set()
    session_ready_requests: set[UUID] = set()
    try:
        while True:
            try:
                message = await asyncio.wait_for(_receive_socket_json(websocket), timeout=1)
            except TimeoutError:
                message = None
            except WebSocketDisconnect:
                return
            except ValueError:
                await websocket.send_json(
                    {
                        "type": "error",
                        "code": "invalid_message",
                        "message": "La demande envoyée n’est pas valide.",
                    }
                )
                continue

            async with sessions() as session:
                if role == "caregiver":
                    live_session = await session.get(CaregiverSession, authentication_id)
                    token_is_valid = (
                        live_session is not None
                        and live_session.revoked_at is None
                        and _utc(live_session.expires_at) > utc_now()
                    )
                else:
                    live_credential = await session.get(DeviceCredential, authentication_id)
                    device = (
                        await session.get(AssistedDevice, live_credential.device_id)
                        if live_credential is not None
                        else None
                    )
                    token_is_valid = (
                        live_credential is not None
                        and live_credential.revoked_at is None
                        and device is not None
                        and device.revoked_at is None
                    )
            if not token_is_valid:
                await websocket.send_json(
                    {
                        "type": "error",
                        "code": "session_expired",
                        "message": "Votre session a expiré. Connectez-vous de nouveau.",
                    }
                )
                await websocket.close(code=1008)
                return

            if message is not None:
                if not isinstance(message, dict):
                    await websocket.send_json(
                        {
                            "type": "error",
                            "code": "invalid_message",
                            "message": "La demande envoyée n’est pas valide.",
                        }
                    )
                    continue
                if role != "caregiver" or message.get("type") != "accept":
                    await websocket.send_json(
                        {
                            "type": "error",
                            "code": "invalid_message",
                            "message": "La demande envoyée n’est pas valide.",
                        }
                    )
                    continue
                request_value = message.get("requestId")
                try:
                    request_id = UUID(request_value) if isinstance(request_value, str) else None
                except ValueError:
                    request_id = None
                if request_id is None:
                    await websocket.send_json(
                        {
                            "type": "error",
                            "code": "invalid_message",
                            "message": "La demande envoyée n’est pas valide.",
                        }
                    )
                    continue
                async with sessions() as session:
                    accepted, error = await _accept_request(request_id, identity, session)
                if error is not None or accepted is None:
                    await websocket.send_json(
                        {
                            "type": "error",
                            "code": error,
                            "requestId": str(request_id),
                            "message": (
                                "La demande a déjà été prise en charge ou a expiré."
                                if error == "request_unavailable"
                                else "Vous ne pouvez pas accéder à cette demande."
                            ),
                        }
                    )
                else:
                    await websocket.send_json({"type": "accepted", "requestId": str(request_id)})

            now = utc_now()
            async with sessions() as session:
                if role == "caregiver":
                    rows = await session.execute(
                        select(HelpRequest, AssistedDevice.label)
                        .join(AssistedDevice, AssistedDevice.id == HelpRequest.device_id)
                        .join(
                            TrustedContact,
                            TrustedContact.device_id == HelpRequest.device_id,
                        )
                        .where(
                            TrustedContact.caregiver_id == identity,
                            TrustedContact.removed_at.is_(None),
                            HelpRequest.state == "pending",
                            HelpRequest.expires_at > now,
                        )
                    )
                    for help_request, device_label in rows:
                        if help_request.id not in notified_requests:
                            await websocket.send_json(
                                {
                                    "type": "help_request",
                                    "requestId": str(help_request.id),
                                    "deviceLabel": device_label,
                                    "expiresAt": help_request.expires_at.isoformat(),
                                }
                            )
                            notified_requests.add(help_request.id)
                    completed = await session.scalars(
                        select(HelpRequest).where(
                            HelpRequest.accepted_by_account_id == identity,
                            HelpRequest.state == "accepted",
                            HelpRequest.session_code.is_not(None),
                            HelpRequest.expires_at > now,
                        )
                    )
                    for help_request in completed:
                        if last_request_states.get(help_request.id) != "ready":
                            caregiver = await session.get(CaregiverAccount, identity)
                            await websocket.send_json(
                                {
                                    "type": "session_ready",
                                    "requestId": str(help_request.id),
                                    "code": help_request.session_code,
                                    "caregiverEmail": (
                                        caregiver.email if caregiver is not None else "Votre proche"
                                    ),
                                }
                            )
                            last_request_states[help_request.id] = "ready"
                else:
                    updates = await session.scalars(
                        select(HelpRequest).where(
                            HelpRequest.device_id == identity,
                            HelpRequest.state.in_(("accepted", "cancelled", "expired")),
                            HelpRequest.expires_at > now,
                        )
                    )
                    for help_request in updates:
                        if (
                            help_request.state == "accepted"
                            and help_request.id not in accepted_requests
                        ):
                            account = await session.get(
                                CaregiverAccount, help_request.accepted_by_account_id
                            )
                            await websocket.send_json(
                                {
                                    "type": "request_accepted",
                                    "requestId": str(help_request.id),
                                    "caregiverEmail": account.email if account else "Votre proche",
                                }
                            )
                            accepted_requests.add(help_request.id)
                        elif (
                            help_request.state in {"cancelled", "expired"}
                            and last_request_states.get(help_request.id) != help_request.state
                        ):
                            await websocket.send_json(
                                {
                                    "type": help_request.state,
                                    "requestId": str(help_request.id),
                                }
                            )
                            last_request_states[help_request.id] = help_request.state
                        if (
                            help_request.session_code is not None
                            and help_request.id not in session_ready_requests
                        ):
                            await websocket.send_json(
                                {
                                    "type": "request_session_ready",
                                    "requestId": str(help_request.id),
                                }
                            )
                            session_ready_requests.add(help_request.id)
    except (WebSocketDisconnect, RuntimeError):
        return
