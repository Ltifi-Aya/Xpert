from __future__ import annotations

import asyncio
import json

import httpx
import pytest

from xpert_backend.services.assistant import (
    AnthropicProvider,
    ChatMessage,
    MistralProvider,
    OpenAIProvider,
    ProviderTimeout,
)


@pytest.mark.parametrize(
    ("provider_type", "options", "expected_url", "expected_answer"),
    [
        (
            MistralProvider,
            {"region": "eu"},
            "https://api.eu.mistral.ai/v1/chat/completions",
            {"choices": [{"message": {"content": "Réponse Mistral"}}]},
        ),
        (
            OpenAIProvider,
            {"region": "eu"},
            "https://eu.api.openai.com/v1/chat/completions",
            {"choices": [{"message": {"content": "Réponse OpenAI"}}]},
        ),
        (
            AnthropicProvider,
            {"inference_geo": "us"},
            "https://api.anthropic.com/v1/messages",
            {"content": [{"type": "text", "text": "Réponse Anthropic"}]},
        ),
    ],
)
def test_providers_use_the_shared_interface_and_parse_answers(
    provider_type: type,
    options: dict,
    expected_url: str,
    expected_answer: dict,
) -> None:
    seen_url: str | None = None
    seen_headers: dict[str, str] | None = None
    seen_payload: dict | None = None

    def handle(request: httpx.Request) -> httpx.Response:
        nonlocal seen_url, seen_headers, seen_payload
        seen_url = str(request.url)
        seen_headers = dict(request.headers)
        seen_payload = json.loads(request.content)
        return httpx.Response(200, json=expected_answer)

    provider = provider_type(
        api_key="test-key",
        model="test-model",
        timeout_seconds=2,
        transport=httpx.MockTransport(handle),
        **options,
    )

    answer = asyncio.run(
        provider.complete(
            "Réponds en français.",
            [ChatMessage(role="user", content="Ma question")],
        )
    )

    assert answer.startswith("Réponse ")
    assert seen_url == expected_url
    assert seen_headers is not None
    if "anthropic" in expected_url:
        assert seen_headers["x-api-key"] == "test-key"
        assert seen_payload is not None
        assert seen_payload["system"] == "Réponds en français."
    else:
        assert seen_headers["authorization"] == "Bearer test-key"
    assert seen_payload is not None
    assert seen_payload["model"] == "test-model"
    if "openai" in expected_url:
        assert seen_payload["store"] is False
        assert seen_payload["max_completion_tokens"] == 700
    elif "mistral" in expected_url:
        assert seen_payload["max_tokens"] == 700


def test_provider_timeout_is_bounded() -> None:
    def handle(_request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("late response")

    provider = MistralProvider(
        api_key="test-key",
        model="test-model",
        timeout_seconds=1,
        region="global",
        transport=httpx.MockTransport(handle),
    )

    with pytest.raises(ProviderTimeout):
        asyncio.run(provider.complete("system", [ChatMessage(role="user", content="Question")]))
