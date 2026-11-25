from __future__ import annotations

import asyncio
from unittest.mock import Mock

from xpert_backend.services.session_codes import (
    MAX_JOIN_ATTEMPTS,
    SESSION_TTL_SECONDS,
    SessionRegistry,
)


def test_code_expires_and_cannot_be_joined() -> None:
    now = [100.0]
    registry = SessionRegistry(clock=lambda: now[0], code_factory=lambda: "123456")
    owner = Mock()
    helper = Mock()

    async def scenario() -> None:
        session = await registry.create(owner)
        now[0] += SESSION_TTL_SECONDS
        joined, error = await registry.join(session.code, helper, "Camille", "127.0.0.1")

        assert joined is None
        assert error == "invalid_or_expired"

    asyncio.run(scenario())


def test_invalid_codes_are_rate_limited_per_client() -> None:
    registry = SessionRegistry(code_factory=lambda: "123456")

    async def scenario() -> None:
        for attempt in range(MAX_JOIN_ATTEMPTS):
            session, error = await registry.join(
                "000000", Mock(), "Camille", "127.0.0.1"
            )
            assert session is None
            assert error == "invalid_or_expired"

        session, error = await registry.join("000000", Mock(), "Camille", "127.0.0.1")
        assert session is None
        assert error == "rate_limited"

    asyncio.run(scenario())


def test_joined_code_cannot_be_reused() -> None:
    registry = SessionRegistry(code_factory=lambda: "123456")
    owner = Mock()
    first_helper = Mock()

    async def scenario() -> None:
        session = await registry.create(owner)
        first, error = await registry.join(
            session.code, first_helper, "Camille", "127.0.0.1"
        )
        second, second_error = await registry.join(
            session.code, Mock(), "Alex", "127.0.0.2"
        )

        assert first is session
        assert error is None
        assert second is None
        assert second_error == "invalid_or_expired"

    asyncio.run(scenario())
