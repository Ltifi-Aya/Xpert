from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from threading import Barrier

import pytest

from xpert_backend.services.session_codes import (
    AttemptLimitExceeded,
    InvalidSessionCode,
    SessionCodeStore,
)


def test_issue_returns_six_digits_and_claim_is_one_time(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("xpert_backend.services.session_codes.secrets.randbelow", lambda _: 42)
    store = SessionCodeStore()
    issued = store.issue()

    assert issued.code == "000042"
    assert issued.expires_at.tzinfo == UTC
    assert store.claim(issued.code, "client-a") == issued.session_id
    with pytest.raises(InvalidSessionCode):
        store.claim(issued.code, "client-a")


def test_expired_code_cannot_be_claimed(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("xpert_backend.services.session_codes.secrets.randbelow", lambda _: 123456)
    monotonic_now = [100.0]
    wall_now = datetime(2026, 11, 24, tzinfo=UTC)
    store = SessionCodeStore(
        ttl_seconds=600,
        monotonic_clock=lambda: monotonic_now[0],
        wall_clock=lambda: wall_now,
    )
    issued = store.issue()

    monotonic_now[0] += 600
    with pytest.raises(InvalidSessionCode):
        store.claim(issued.code, "client-a")


def test_failed_claims_are_limited_per_client(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("xpert_backend.services.session_codes.secrets.randbelow", lambda _: 123456)
    store = SessionCodeStore(max_attempts=2)

    with pytest.raises(InvalidSessionCode):
        store.claim("000001", "client-a")
    with pytest.raises(InvalidSessionCode):
        store.claim("000001", "client-a")
    with pytest.raises(AttemptLimitExceeded) as error:
        store.claim("000001", "client-a")
    assert error.value.retry_after_seconds == 600
    with pytest.raises(AttemptLimitExceeded):
        store.claim("123456", "client-a")

    issued = store.issue()
    assert store.claim(issued.code, "client-b") == issued.session_id


def test_code_can_only_be_claimed_once_when_requests_race(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr("xpert_backend.services.session_codes.secrets.randbelow", lambda _: 123456)
    store = SessionCodeStore(max_attempts=5)
    issued = store.issue()
    barrier = Barrier(2)

    def claim(client_key: str) -> str:
        barrier.wait()
        try:
            store.claim(issued.code, client_key)
            return "claimed"
        except InvalidSessionCode:
            return "invalid"

    with ThreadPoolExecutor(max_workers=2) as executor:
        outcomes = list(executor.map(claim, ("client-a", "client-b")))

    assert sorted(outcomes) == ["claimed", "invalid"]


def test_attempt_tracking_has_a_bounded_client_count(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr("xpert_backend.services.session_codes.MAX_TRACKED_CLIENTS", 1)
    store = SessionCodeStore(max_attempts=5)

    with pytest.raises(InvalidSessionCode):
        store.claim("000001", "client-a")
    with pytest.raises(AttemptLimitExceeded):
        store.claim("000001", "client-b")
