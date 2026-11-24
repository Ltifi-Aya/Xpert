import re
import secrets
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from threading import Lock
from uuid import UUID, uuid4

CODE_LENGTH = 6
CODE_SPACE_SIZE = 10**CODE_LENGTH
MAX_ACTIVE_CODES = 10_000
MAX_TRACKED_CLIENTS = 10_000
MAX_CODE_GENERATION_ATTEMPTS = 10
CODE_PATTERN = re.compile(r"^\d{6}$")


class InvalidSessionCode(Exception):
    """The supplied code is unknown, expired, or already used."""


class AttemptLimitExceeded(Exception):
    def __init__(self, retry_after_seconds: int) -> None:
        super().__init__("Session-code attempt limit exceeded.")
        self.retry_after_seconds = retry_after_seconds


class SessionStoreFull(Exception):
    """The in-memory store cannot safely accept another active session."""


@dataclass(frozen=True)
class IssuedSessionCode:
    session_id: UUID
    code: str
    expires_at: datetime


@dataclass(frozen=True)
class _ActiveSessionCode:
    session_id: UUID
    deadline: float


@dataclass
class _AttemptWindow:
    failures: int
    deadline: float


def _utc_now() -> datetime:
    return datetime.now(UTC)


class SessionCodeStore:
    def __init__(
        self,
        *,
        ttl_seconds: int = 600,
        max_attempts: int = 5,
        monotonic_clock: Callable[[], float] = time.monotonic,
        wall_clock: Callable[[], datetime] = _utc_now,
    ) -> None:
        if ttl_seconds < 1:
            raise ValueError("ttl_seconds must be positive.")
        if max_attempts < 1:
            raise ValueError("max_attempts must be positive.")

        self._ttl_seconds = ttl_seconds
        self._max_attempts = max_attempts
        self._monotonic_clock = monotonic_clock
        self._wall_clock = wall_clock
        self._active_codes: dict[str, _ActiveSessionCode] = {}
        self._attempt_windows: dict[str, _AttemptWindow] = {}
        self._lock = Lock()

    def issue(self) -> IssuedSessionCode:
        with self._lock:
            now = self._monotonic_clock()
            self._purge_expired(now)
            if len(self._active_codes) >= MAX_ACTIVE_CODES:
                raise SessionStoreFull

            for _ in range(MAX_CODE_GENERATION_ATTEMPTS):
                code = f"{secrets.randbelow(CODE_SPACE_SIZE):0{CODE_LENGTH}d}"
                if code not in self._active_codes:
                    session_id = uuid4()
                    expires_at = self._wall_clock() + timedelta(seconds=self._ttl_seconds)
                    self._active_codes[code] = _ActiveSessionCode(
                        session_id=session_id,
                        deadline=now + self._ttl_seconds,
                    )
                    return IssuedSessionCode(
                        session_id=session_id,
                        code=code,
                        expires_at=expires_at,
                    )

            raise SessionStoreFull

    def claim(self, code: str, client_key: str) -> UUID:
        with self._lock:
            now = self._monotonic_clock()
            self._purge_expired(now)
            self._check_attempt_limit(client_key, now)

            session = self._active_codes.get(code) if CODE_PATTERN.fullmatch(code) else None
            if session is None:
                self._record_failed_attempt(client_key, now)
                raise InvalidSessionCode

            del self._active_codes[code]
            self._attempt_windows.pop(client_key, None)
            return session.session_id

    def _check_attempt_limit(self, client_key: str, now: float) -> None:
        window = self._attempt_windows.get(client_key)
        if window is not None and window.failures >= self._max_attempts:
            retry_after = max(1, int(window.deadline - now + 0.999))
            raise AttemptLimitExceeded(retry_after)

    def _record_failed_attempt(self, client_key: str, now: float) -> None:
        window = self._attempt_windows.get(client_key)
        if window is None:
            if len(self._attempt_windows) >= MAX_TRACKED_CLIENTS:
                raise AttemptLimitExceeded(self._ttl_seconds)
            window = _AttemptWindow(failures=0, deadline=now + self._ttl_seconds)
            self._attempt_windows[client_key] = window

        window.failures += 1

    def _purge_expired(self, now: float) -> None:
        expired_codes = [
            code for code, session in self._active_codes.items() if session.deadline <= now
        ]
        for code in expired_codes:
            del self._active_codes[code]

        expired_clients = [
            client_key
            for client_key, window in self._attempt_windows.items()
            if window.deadline <= now
        ]
        for client_key in expired_clients:
            del self._attempt_windows[client_key]
