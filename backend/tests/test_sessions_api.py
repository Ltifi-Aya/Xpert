from fastapi.testclient import TestClient

from xpert_backend.main import app
from xpert_backend.services.session_codes import SessionRegistry


def test_health_endpoint() -> None:
    with TestClient(app) as client:
        assert client.get("/health").json() == {"status": "ok"}


def test_consent_gates_peer_signalling() -> None:
    app.state.session_registry = SessionRegistry(code_factory=lambda: "123456")
    with TestClient(app) as client, client.websocket_connect("/ws/help") as owner:
        owner.send_json({"type": "create"})
        created = owner.receive_json()
        assert created == {"type": "created", "code": "123456", "expiresIn": 600}

        with client.websocket_connect("/ws/help") as helper:
            helper.send_json({"type": "join", "code": "123456", "name": "Camille"})
            assert helper.receive_json() == {"type": "waiting_for_consent"}
            assert owner.receive_json() == {"type": "incoming", "name": "Camille"}

            helper.send_json(
                {"type": "signal", "signalType": "offer", "data": {"sdp": "offer"}}
            )
            assert helper.receive_json()["code"] == "consent_required"

            owner.send_json({"type": "accept"})
            assert helper.receive_json() == {"type": "accepted"}
            assert owner.receive_json() == {"type": "accepted"}

            helper.send_json(
                {"type": "signal", "signalType": "offer", "data": {"sdp": "offer"}}
            )
            assert owner.receive_json() == {
                "type": "signal",
                "signalType": "offer",
                "data": {"sdp": "offer"},
            }


def test_invalid_code_has_non_disclosing_error() -> None:
    app.state.session_registry = SessionRegistry()
    with TestClient(app) as client, client.websocket_connect("/ws/help") as helper:
        helper.send_json({"type": "join", "code": "999999", "name": "Camille"})
        response = helper.receive_json()
        assert response["code"] == "invalid_or_expired"
        assert response["message"].startswith("Code faux ou expiré.")
