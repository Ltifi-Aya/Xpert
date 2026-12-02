from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from xpert_backend.api import assistant as assistant_api
from xpert_backend.main import app
from xpert_backend.services.assistant import (
    ChatMessage,
    ProviderConnectionError,
    ProviderTimeout,
)
from xpert_backend.services.daily_question_limit import DailyQuestionLimiter


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Iterator[TestClient]:
    for name in (
        "AI_API_KEY",
        "AI_PROVIDER",
        "AI_MODEL",
        "AI_MISTRAL_REGION",
        "AI_ANTHROPIC_INFERENCE_GEO",
        "AI_OPENAI_REGION",
    ):
        monkeypatch.delenv(name, raising=False)
    app.state.assistant_daily_limiter = DailyQuestionLimiter(
        20, tmp_path / "assistant-usage.sqlite3"
    )
    with TestClient(app) as test_client:
        yield test_client


def test_missing_key_uses_explicit_demo_response(client: TestClient) -> None:
    assert client.get("/assistant/status").json() == {"mode": "demo", "provider": None}

    response = client.post(
        "/assistant/ask",
        json={"question": "Ma question secrète", "history": []},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["mode"] == "demo"
    assert "Réponse de démonstration" in body["answer"]
    assert "Ma question secrète" not in body["answer"]


def test_daily_limit_returns_a_french_error(client: TestClient, tmp_path: Path) -> None:
    app.state.assistant_daily_limiter = DailyQuestionLimiter(1, tmp_path / "limited-usage.sqlite3")
    payload = {"question": "Comment compresser un PDF ?", "history": []}

    assert client.post("/assistant/ask", json=payload).status_code == 200
    response = client.post("/assistant/ask", json=payload)

    assert response.status_code == 429
    assert response.json()["detail"]["code"] == "daily_limit"
    assert "limite quotidienne" in response.json()["detail"]["message"]


def test_provider_receives_history_and_detected_software(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("AI_API_KEY", "test-key")
    monkeypatch.setenv("AI_PROVIDER", "mistral")
    monkeypatch.setenv("AI_MODEL", "test-model")

    class StubProvider:
        def __init__(self) -> None:
            self.prompt = ""
            self.messages: list[ChatMessage] = []

        async def complete(self, system_prompt: str, messages: list[ChatMessage]) -> str:
            self.prompt = system_prompt
            self.messages = messages
            return "Voici deux étapes simples."

    stub = StubProvider()
    monkeypatch.setattr(assistant_api, "create_provider", lambda _settings: stub)

    response = client.post(
        "/assistant/ask",
        json={
            "question": "Et ensuite ?",
            "history": [{"role": "user", "content": "Ouvrir Word"}],
            "detectedSoftware": ["word"],
        },
    )

    assert response.status_code == 200
    assert response.json() == {"answer": "Voici deux étapes simples.", "mode": "live"}
    assert "Microsoft Word" in stub.prompt
    assert "Microsoft Excel" not in stub.prompt
    assert [message.content for message in stub.messages] == ["Ouvrir Word", "Et ensuite ?"]


def test_provider_timeout_is_returned_as_a_french_error(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("AI_API_KEY", "test-key")
    monkeypatch.setenv("AI_PROVIDER", "openai")
    monkeypatch.setenv("AI_MODEL", "test-model")

    class TimeoutProvider:
        async def complete(self, _system_prompt: str, _messages: list[ChatMessage]) -> str:
            raise ProviderTimeout

    monkeypatch.setattr(assistant_api, "create_provider", lambda _settings: TimeoutProvider())

    response = client.post("/assistant/ask", json={"question": "Aidez-moi"})

    assert response.status_code == 504
    assert response.json()["detail"]["code"] == "timeout"
    assert "trop de temps" in response.json()["detail"]["message"]


def test_provider_connection_failure_is_distinct_from_service_failure(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("AI_API_KEY", "test-key")
    monkeypatch.setenv("AI_PROVIDER", "openai")
    monkeypatch.setenv("AI_MODEL", "test-model")

    class DisconnectedProvider:
        async def complete(self, _system_prompt: str, _messages: list[ChatMessage]) -> str:
            raise ProviderConnectionError

    monkeypatch.setattr(assistant_api, "create_provider", lambda _settings: DisconnectedProvider())

    response = client.post("/assistant/ask", json={"question": "Aidez-moi"})

    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "no_connection"
    assert "connexion" in response.json()["detail"]["message"]


def test_invalid_question_size_is_rejected(client: TestClient) -> None:
    response = client.post("/assistant/ask", json={"question": "x" * 2001})

    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "invalid_request"
    assert "conversation ne respecte pas" in response.json()["detail"]["message"]
