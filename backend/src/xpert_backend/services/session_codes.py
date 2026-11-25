"""Short-lived, single-use pairing codes for remote assistance."""

from __future__ import annotations

import asyncio
import secrets
import time
from collections import defaultdict, deque
from dataclasses import dataclass, field
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from collections.abc import Callable

    from fastapi import WebSocket

SESSION_TTL_SECONDS = 10 * 60
MAX_JOIN_ATTEMPTS = 5
ATTEMPT_WINDOW_SECONDS = 10 * 60


@dataclass(slots=True)
class AssistanceSession:
    code: str
    owner: WebSocket
    expires_at: float
    helper: WebSocket | None = None
    helper_name: str | None = None
    accepted: bool = False
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)


class SessionRegistry:
    """Keeps pairings transiently in memory for one local backend process."""

    def __init__(
        self,
        *,
        clock: Callable[[], float] = time.monotonic,
        code_factory: Callable[[], str] | None = None,
    ) -> None:
        self._clock = clock
        self._code_factory = code_factory or (lambda: f"{secrets.randbelow(1_000_000):06d}")
        self._sessions: dict[str, AssistanceSession] = {}
        self._join_attempts: dict[str, deque[float]] = defaultdict(deque)
        self._lock = asyncio.Lock()

    async def create(self, owner: WebSocket) -> AssistanceSession:
        async with self._lock:
            self._remove_expired()
            for _ in range(10):
                code = self._code_factory()
                if code not in self._sessions:
                    session = AssistanceSession(
                        code=code,
                        owner=owner,
                        expires_at=self._clock() + SESSION_TTL_SECONDS,
                    )
                    self._sessions[code] = session
                    return session
        raise RuntimeError("Could not allocate a unique assistance code.")

    async def join(
        self, code: str, helper: WebSocket, helper_name: str, client_address: str
    ) -> tuple[AssistanceSession | None, str | None]:
        async with self._lock:
            now = self._clock()
            attempts = self._join_attempts[client_address]
            while attempts and now - attempts[0] >= ATTEMPT_WINDOW_SECONDS:
                attempts.popleft()
            if len(attempts) >= MAX_JOIN_ATTEMPTS:
                return None, "rate_limited"

            session = self._sessions.get(code)
            if session is None or session.expires_at <= now or session.helper is not None:
                attempts.append(now)
                if session is not None and session.expires_at <= now:
                    self._sessions.pop(code, None)
                return None, "invalid_or_expired"

            attempts.clear()
            session.helper = helper
            session.helper_name = helper_name
            return session, None

    async def set_consent(
        self, session: AssistanceSession, owner: WebSocket, accepted: bool
    ) -> WebSocket | None:
        async with self._lock:
            if (
                self._sessions.get(session.code) is not session
                or session.owner is not owner
                or session.expires_at <= self._clock()
                or session.helper is None
            ):
                return None
            if accepted:
                session.accepted = True
                return session.helper
            self._sessions.pop(session.code, None)
            return session.helper

    async def peer_for(
        self, session: AssistanceSession, sender: WebSocket
    ) -> WebSocket | None:
        async with session.lock:
            if (
                self._sessions.get(session.code) is not session
                or not session.accepted
                or session.expires_at <= self._clock()
            ):
                return None
            if sender is session.owner:
                return session.helper
            if sender is session.helper:
                return session.owner
            return None

    async def seconds_remaining(self, session: AssistanceSession) -> float:
        return max(0.0, session.expires_at - self._clock())

    async def remove(self, session: AssistanceSession) -> None:
        async with self._lock:
            if self._sessions.get(session.code) is session:
                self._sessions.pop(session.code, None)

    def _remove_expired(self) -> None:
        now = self._clock()
        expired = [
            code for code, session in self._sessions.items() if session.expires_at <= now
        ]
        for code in expired:
            self._sessions.pop(code, None)
