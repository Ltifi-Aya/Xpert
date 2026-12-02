"""Provider-neutral interface and HTTP clients for the AI assistant."""

from __future__ import annotations

import asyncio
import os
from dataclasses import dataclass
from typing import Literal, Protocol

import httpx

ProviderName = Literal["mistral", "anthropic", "openai"]
MessageRole = Literal["user", "assistant"]


@dataclass(frozen=True, slots=True)
class ChatMessage:
    role: MessageRole
    content: str


class AssistantProvider(Protocol):
    async def complete(self, system_prompt: str, messages: list[ChatMessage]) -> str: ...


class AssistantConfigurationError(Exception):
    """The backend environment does not describe a supported provider."""


class ProviderUnavailable(Exception):
    """The configured remote provider did not return a usable response."""


class ProviderConnectionError(ProviderUnavailable):
    """The backend could not establish or keep a connection to the provider."""


class ProviderTimeout(ProviderUnavailable):
    """The configured remote provider exceeded the request timeout."""


@dataclass(frozen=True, slots=True)
class AssistantSettings:
    provider: ProviderName | None
    api_key: str | None
    model: str | None
    timeout_seconds: int

    @property
    def is_demo(self) -> bool:
        return self.api_key is None


def _positive_integer(name: str, default: int, maximum: int) -> int:
    raw_value = os.getenv(name)
    if raw_value is None or not raw_value.strip():
        return default
    try:
        value = int(raw_value)
    except ValueError as error:
        raise AssistantConfigurationError(f"{name} must be an integer.") from error
    if not 1 <= value <= maximum:
        raise AssistantConfigurationError(f"{name} must be between 1 and {maximum}.")
    return value


def daily_question_limit() -> int:
    return _positive_integer("AI_DAILY_QUESTION_LIMIT", default=20, maximum=1000)


def load_settings() -> AssistantSettings:
    timeout_seconds = _positive_integer("AI_REQUEST_TIMEOUT_SECONDS", default=20, maximum=25)
    api_key = os.getenv("AI_API_KEY", "").strip()
    if not api_key:
        return AssistantSettings(
            provider=None,
            api_key=None,
            model=None,
            timeout_seconds=timeout_seconds,
        )

    provider_value = os.getenv("AI_PROVIDER", "").strip().lower()
    if provider_value not in {"mistral", "anthropic", "openai"}:
        raise AssistantConfigurationError("AI_PROVIDER must name a supported provider.")
    model = os.getenv("AI_MODEL", "").strip()
    if not model:
        raise AssistantConfigurationError("AI_MODEL must name the selected provider model.")

    if provider_value == "mistral":
        provider: ProviderName = "mistral"
    elif provider_value == "anthropic":
        provider = "anthropic"
    else:
        provider = "openai"
    return AssistantSettings(
        provider=provider, api_key=api_key, model=model, timeout_seconds=timeout_seconds
    )


class _HTTPProvider:
    def __init__(
        self,
        api_key: str,
        model: str,
        timeout_seconds: int,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._api_key = api_key
        self._model = model
        self._timeout_seconds = timeout_seconds
        self._transport = transport

    async def _post(self, url: str, headers: dict[str, str], payload: dict) -> dict:
        try:
            async with asyncio.timeout(self._timeout_seconds):
                async with httpx.AsyncClient(
                    timeout=self._timeout_seconds,
                    follow_redirects=False,
                    transport=self._transport,
                ) as client:
                    response = await client.post(url, headers=headers, json=payload)
        except TimeoutError as error:
            raise ProviderTimeout from error
        except httpx.TimeoutException as error:
            raise ProviderTimeout from error
        except httpx.RequestError as error:
            raise ProviderConnectionError from error

        if not response.is_success:
            raise ProviderUnavailable
        try:
            result = response.json()
        except ValueError as error:
            raise ProviderUnavailable from error
        if not isinstance(result, dict):
            raise ProviderUnavailable
        return result

    @staticmethod
    def _chat_content(result: dict) -> str:
        try:
            content = result["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError) as error:
            raise ProviderUnavailable from error
        if not isinstance(content, str) or not content.strip():
            raise ProviderUnavailable
        return content.strip()


class MistralProvider(_HTTPProvider):
    def __init__(self, *args, region: str, **kwargs) -> None:
        super().__init__(*args, **kwargs)
        if region not in {"global", "eu"}:
            raise AssistantConfigurationError("AI_MISTRAL_REGION must be global or eu.")
        self._url = (
            "https://api.eu.mistral.ai/v1/chat/completions"
            if region == "eu"
            else "https://api.mistral.ai/v1/chat/completions"
        )

    async def complete(self, system_prompt: str, messages: list[ChatMessage]) -> str:
        result = await self._post(
            self._url,
            {
                "Authorization": f"Bearer {self._api_key}",
                "Content-Type": "application/json",
            },
            {
                "model": self._model,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    *({"role": message.role, "content": message.content} for message in messages),
                ],
                "max_tokens": 700,
            },
        )
        return self._chat_content(result)


class OpenAIProvider(_HTTPProvider):
    def __init__(self, *args, region: str, **kwargs) -> None:
        super().__init__(*args, **kwargs)
        if region not in {"global", "eu"}:
            raise AssistantConfigurationError("AI_OPENAI_REGION must be global or eu.")
        host = "eu.api.openai.com" if region == "eu" else "api.openai.com"
        self._url = f"https://{host}/v1/chat/completions"

    async def complete(self, system_prompt: str, messages: list[ChatMessage]) -> str:
        result = await self._post(
            self._url,
            {
                "Authorization": f"Bearer {self._api_key}",
                "Content-Type": "application/json",
            },
            {
                "model": self._model,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    *({"role": message.role, "content": message.content} for message in messages),
                ],
                "max_completion_tokens": 700,
                "store": False,
            },
        )
        return self._chat_content(result)


class AnthropicProvider(_HTTPProvider):
    def __init__(self, *args, inference_geo: str, **kwargs) -> None:
        super().__init__(*args, **kwargs)
        if inference_geo not in {"global", "us"}:
            raise AssistantConfigurationError("AI_ANTHROPIC_INFERENCE_GEO must be global or us.")
        self._inference_geo = inference_geo

    async def complete(self, system_prompt: str, messages: list[ChatMessage]) -> str:
        result = await self._post(
            "https://api.anthropic.com/v1/messages",
            {
                "x-api-key": self._api_key,
                "anthropic-version": "2023-06-01",
                "Content-Type": "application/json",
            },
            {
                "model": self._model,
                "system": system_prompt,
                "messages": [
                    {"role": message.role, "content": message.content} for message in messages
                ],
                "max_tokens": 700,
                "inference_geo": self._inference_geo,
            },
        )
        content = result.get("content")
        if not isinstance(content, list):
            raise ProviderUnavailable
        text = "\n".join(
            block["text"]
            for block in content
            if isinstance(block, dict)
            and block.get("type") == "text"
            and isinstance(block.get("text"), str)
        ).strip()
        if not text:
            raise ProviderUnavailable
        return text


def create_provider(settings: AssistantSettings) -> AssistantProvider:
    if settings.provider is None or settings.api_key is None or settings.model is None:
        raise AssistantConfigurationError("An API key and provider are required.")

    options = {
        "api_key": settings.api_key,
        "model": settings.model,
        "timeout_seconds": settings.timeout_seconds,
    }
    if settings.provider == "mistral":
        return MistralProvider(
            **options, region=os.getenv("AI_MISTRAL_REGION", "eu").strip().lower()
        )
    if settings.provider == "anthropic":
        return AnthropicProvider(
            **options,
            inference_geo=os.getenv("AI_ANTHROPIC_INFERENCE_GEO", "global").strip().lower(),
        )
    if settings.provider == "openai":
        return OpenAIProvider(
            **options, region=os.getenv("AI_OPENAI_REGION", "global").strip().lower()
        )
    raise AssistantConfigurationError("AI_PROVIDER must name a supported provider.")
