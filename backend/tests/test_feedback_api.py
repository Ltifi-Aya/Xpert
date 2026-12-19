from contextlib import asynccontextmanager
from datetime import datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient

from xpert_backend.main import app

VALID_FEEDBACK = {
    "rating": "positive",
    "comment": "Les explications sont claires.",
    "screen": "documents",
    "app_version": "0.1.0",
    "consent": True,
}


@pytest.fixture(autouse=True)
def disable_feedback_database(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("FEEDBACK_DATABASE_URL", raising=False)


class FakeConnection:
    def __init__(self) -> None:
        self.query: str | None = None
        self.parameters: tuple[Any, ...] | None = None
        self.committed = False

    async def execute(self, query: str, parameters: tuple[Any, ...]) -> None:
        self.query = query
        self.parameters = parameters

    async def commit(self) -> None:
        self.committed = True


class FakePool:
    def __init__(self) -> None:
        self.connection_instance = FakeConnection()

    @asynccontextmanager
    async def connection(self) -> Any:
        yield self.connection_instance


def test_feedback_requires_explicit_consent() -> None:
    with TestClient(app) as client:
        response = client.post("/feedback", json={**VALID_FEEDBACK, "consent": False})

    assert response.status_code == 403
    assert response.json()["detail"]["code"] == "consent_required"


def test_feedback_rejects_personal_data_fields_and_invalid_screens() -> None:
    with TestClient(app) as client:
        extra_field = client.post("/feedback", json={**VALID_FEEDBACK, "name": "Camille"})
        invalid_screen = client.post(
            "/feedback", json={**VALID_FEEDBACK, "screen": "client-contract.pdf"}
        )

    assert extra_field.status_code == 422
    assert extra_field.json()["detail"]["code"] == "invalid_feedback"
    assert invalid_screen.status_code == 422
    assert invalid_screen.json()["detail"]["code"] == "invalid_feedback"


def test_feedback_returns_clear_unavailable_response_without_database() -> None:
    with TestClient(app) as client:
        response = client.post("/feedback", json=VALID_FEEDBACK)

    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "feedback_unavailable"


def test_feedback_is_saved_only_after_consent(monkeypatch: Any) -> None:
    pool = FakePool()

    @asynccontextmanager
    async def feedback_lifespan(application: Any) -> Any:
        application.state.feedback_pool = pool
        yield
        application.state.feedback_pool = None

    monkeypatch.setattr(app.router, "lifespan_context", feedback_lifespan)
    with TestClient(app) as client:
        response = client.post("/feedback", json=VALID_FEEDBACK)

    assert response.status_code == 201
    assert response.json() == {"status": "received"}
    assert pool.connection_instance.query is not None
    assert "consented_at" in pool.connection_instance.query
    assert pool.connection_instance.parameters is not None
    assert pool.connection_instance.parameters[:4] == (
        "positive",
        "Les explications sont claires.",
        "documents",
        "0.1.0",
    )
    assert all(isinstance(value, datetime) for value in pool.connection_instance.parameters[4:])
    assert pool.connection_instance.committed
