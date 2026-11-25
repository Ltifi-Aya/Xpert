"""WebSocket signalling for consent-gated WebRTC peer connections."""

from __future__ import annotations

import asyncio
import json
from typing import Any

from anyio import BrokenResourceError, ClosedResourceError
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from xpert_backend.services.session_codes import (
    SESSION_TTL_SECONDS,
    AssistanceSession,
    SessionRegistry,
)

router = APIRouter()
MAX_SIGNAL_BYTES = 64 * 1024
SIGNAL_TYPES = {"offer", "answer", "ice"}


def _validated_name(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    name = " ".join(value.split())
    return name[:60] or None


async def _send_error(websocket: WebSocket, code: str, message: str) -> None:
    await websocket.send_json({"type": "error", "code": code, "message": message})


async def _receive_object(websocket: WebSocket) -> dict[str, Any] | None:
    try:
        value = await websocket.receive_json()
    except (ValueError, WebSocketDisconnect):
        return None
    return value if isinstance(value, dict) else None


async def _send_expired(session: AssistanceSession, peer: WebSocket) -> None:
    try:
        await peer.send_json(
            {
                "type": "error",
                "code": "session_expired",
                "message": "Le code d’aide a expiré. Demandez un nouveau code.",
            }
        )
    except (
        BrokenResourceError,
        ClosedResourceError,
        RuntimeError,
        WebSocketDisconnect,
    ):
        pass


async def _owner_loop(
    websocket: WebSocket, registry: SessionRegistry, session: AssistanceSession
) -> None:
    try:
        while True:
            try:
                message = await asyncio.wait_for(
                    _receive_object(websocket),
                    timeout=await registry.seconds_remaining(session),
                )
            except TimeoutError:
                await _send_error(
                    websocket,
                    "session_expired",
                    "Le code d’aide a expiré. Demandez un nouveau code.",
                )
                if session.helper is not None:
                    await _send_expired(session, session.helper)
                return
            if message is None:
                return

            message_type = message.get("type")
            if message_type == "end":
                helper = await registry.peer_for(session, websocket)
                if helper is not None:
                    await helper.send_json({"type": "ended"})
                return
            if message_type in {"accept", "decline"}:
                helper = await registry.set_consent(
                    session, websocket, accepted=message_type == "accept"
                )
                if helper is None:
                    await _send_error(
                        websocket,
                        "session_expired",
                        "Le code d’aide a expiré. Demandez un nouveau code.",
                    )
                    return
                if message_type == "decline":
                    await helper.send_json(
                        {
                            "type": "declined",
                            "message": "La demande de partage a été refusée.",
                        }
                    )
                    await websocket.send_json({"type": "declined"})
                    return
                await helper.send_json({"type": "accepted"})
                await websocket.send_json({"type": "accepted"})
                continue

            await _relay_signal(websocket, message, registry, session)
    finally:
        await registry.remove(session)
        if session.helper is not None:
            try:
                await session.helper.send_json({"type": "ended"})
            except (
                BrokenResourceError,
                ClosedResourceError,
                RuntimeError,
                WebSocketDisconnect,
            ):
                pass


async def _helper_loop(
    websocket: WebSocket, registry: SessionRegistry, session: AssistanceSession
) -> None:
    try:
        while True:
            try:
                message = await asyncio.wait_for(
                    _receive_object(websocket),
                    timeout=await registry.seconds_remaining(session),
                )
            except TimeoutError:
                await _send_error(
                    websocket,
                    "session_expired",
                    "Le code d’aide a expiré. Demandez un nouveau code.",
                )
                return
            if message is None:
                return
            if message.get("type") == "end":
                owner = await registry.peer_for(session, websocket)
                if owner is not None:
                    await owner.send_json({"type": "ended"})
                return
            await _relay_signal(websocket, message, registry, session)
    finally:
        await registry.remove(session)
        try:
            await session.owner.send_json({"type": "ended"})
        except (
            BrokenResourceError,
            ClosedResourceError,
            RuntimeError,
            WebSocketDisconnect,
        ):
            pass


async def _relay_signal(
    sender: WebSocket,
    message: dict[str, Any],
    registry: SessionRegistry,
    session: AssistanceSession,
) -> None:
    if message.get("type") != "signal" or message.get("signalType") not in SIGNAL_TYPES:
        await _send_error(sender, "invalid_message", "Message de signalisation invalide.")
        return
    data = message.get("data")
    try:
        encoded_size = len(json.dumps(data, separators=(",", ":")).encode("utf-8"))
    except (TypeError, ValueError):
        encoded_size = MAX_SIGNAL_BYTES + 1
    if not isinstance(data, dict) or encoded_size > MAX_SIGNAL_BYTES:
        await _send_error(sender, "invalid_message", "Message de signalisation invalide.")
        return

    peer = await registry.peer_for(session, sender)
    if peer is None:
        await _send_error(
            sender,
            "consent_required",
            "Le partage doit être accepté avant la connexion.",
        )
        return
    try:
        await peer.send_json(
            {"type": "signal", "signalType": message["signalType"], "data": data}
        )
    except (RuntimeError, WebSocketDisconnect):
        await _send_error(
            sender, "connection_lost", "La connexion avec votre proche a été interrompue."
        )


@router.websocket("/ws/help")
async def assistance_socket(websocket: WebSocket) -> None:
    await websocket.accept()
    registry: SessionRegistry = websocket.app.state.session_registry
    message = await _receive_object(websocket)
    if message is None:
        await websocket.close(code=1008)
        return

    role = message.get("type")
    if role == "create":
        name = _validated_name(message.get("name", "Votre proche"))
        if name is None:
            await _send_error(websocket, "invalid_name", "Le prénom est invalide.")
            await websocket.close(code=1008)
            return
        session = await registry.create(websocket)
        await websocket.send_json(
            {
                "type": "created",
                "code": session.code,
                "expiresIn": SESSION_TTL_SECONDS,
            }
        )
        await _owner_loop(websocket, registry, session)
        return

    if role != "join":
        await _send_error(websocket, "invalid_message", "Message de connexion invalide.")
        await websocket.close(code=1008)
        return

    code = message.get("code")
    name = _validated_name(message.get("name"))
    client_address = websocket.client.host if websocket.client is not None else "unknown"
    if (
        not isinstance(code, str)
        or len(code) != 6
        or not code.isascii()
        or not code.isdigit()
        or name is None
    ):
        await _send_error(
            websocket,
            "invalid_or_expired",
            "Code faux ou expiré. Vérifiez le code auprès de votre proche.",
        )
        await websocket.close(code=1008)
        return

    session, error = await registry.join(code, websocket, name, client_address)
    if error is not None:
        if error == "rate_limited":
            await _send_error(
                websocket,
                error,
                "Trop d’essais. Attendez quelques minutes avant de réessayer.",
            )
        else:
            await _send_error(
                websocket,
                error,
                "Code faux ou expiré. Vérifiez le code auprès de votre proche.",
            )
        await websocket.close(code=1008)
        return

    assert session is not None
    await websocket.send_json({"type": "waiting_for_consent"})
    try:
        await session.owner.send_json({"type": "incoming", "name": name})
    except (RuntimeError, WebSocketDisconnect):
        await registry.remove(session)
        await _send_error(
            websocket,
            "connection_lost",
            "La connexion avec votre proche a été interrompue.",
        )
        return
    await _helper_loop(websocket, registry, session)
