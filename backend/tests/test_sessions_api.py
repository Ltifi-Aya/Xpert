import re
from datetime import datetime
from uuid import UUID

from fastapi.testclient import TestClient


def test_create_and_claim_session_code_once(client: TestClient) -> None:
    created = client.post("/api/v1/sessions")

    assert created.status_code == 201
    assert created.headers["cache-control"] == "no-store"
    payload = created.json()
    assert re.fullmatch(r"\d{6}", payload["code"])
    session_id = UUID(payload["session_id"])
    expiry = datetime.fromisoformat(payload["expires_at"].replace("Z", "+00:00"))
    assert expiry.tzinfo is not None

    claimed = client.post("/api/v1/sessions/claim", json={"code": payload["code"]})
    assert claimed.status_code == 200
    assert claimed.headers["cache-control"] == "no-store"
    assert claimed.json() == {"session_id": str(session_id), "status": "claimed"}

    reused = client.post("/api/v1/sessions/claim", json={"code": payload["code"]})
    assert reused.status_code == 404
    assert reused.json()["detail"] == "Code invalide ou expiré."


def test_claim_attempt_limit_and_french_validation_errors(client: TestClient) -> None:
    created = client.post("/api/v1/sessions")
    correct_code = created.json()["code"]
    wrong_code = "000000" if correct_code != "000000" else "000001"

    for _ in range(3):
        invalid = client.post("/api/v1/sessions/claim", json={"code": wrong_code})
        assert invalid.status_code == 404

    limited = client.post("/api/v1/sessions/claim", json={"code": wrong_code})
    assert limited.status_code == 429
    assert limited.headers["retry-after"] == "600"
    assert limited.json()["detail"] == "Trop de tentatives. Réessayez après le délai indiqué."

    still_limited = client.post("/api/v1/sessions/claim", json={"code": correct_code})
    assert still_limited.status_code == 429

    invalid_request = client.post("/api/v1/sessions/claim", json={"code": "bad"})
    assert invalid_request.status_code == 422
    assert invalid_request.json()["detail"] == "La requête est invalide."
