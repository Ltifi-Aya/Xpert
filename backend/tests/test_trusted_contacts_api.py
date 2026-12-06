from __future__ import annotations

import hashlib
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select, update
from starlette.websockets import WebSocketDisconnect

from xpert_backend.models import (
    CaregiverAccount,
    CaregiverSession,
    DeviceCredential,
    Invitation,
    TrustedContact,
)

PASSWORD = "correct horse battery staple"


def _sync_database_engine(client: TestClient):
    async_url = client.app.state.trusted_contacts_database.engine.url
    driver_name = (
        "postgresql+psycopg" if async_url.get_backend_name() == "postgresql" else "sqlite+pysqlite"
    )
    return create_engine(async_url.set(drivername=driver_name))


def _database_scalar(client: TestClient, statement: Any) -> Any:
    engine = _sync_database_engine(client)
    try:
        with engine.connect() as connection:
            return connection.execute(statement).scalar_one()
    finally:
        engine.dispose()


def _database_execute(client: TestClient, statement: Any) -> None:
    engine = _sync_database_engine(client)
    try:
        with engine.begin() as connection:
            connection.execute(statement)
    finally:
        engine.dispose()


def register_caregiver(
    client: TestClient,
    email: str = "helper@example.test",
    password: str = PASSWORD,
) -> dict[str, Any]:
    response = client.post(
        "/trusted/auth/register",
        json={"email": email, "password": password},
    )
    assert response.status_code == 201
    return response.json()


def create_invitation(client: TestClient, token: str) -> dict[str, Any]:
    response = client.post(
        "/trusted/invitations",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 201
    return response.json()


def pair_device(
    client: TestClient,
    code: str,
    existing_device_token: str | None = None,
) -> dict[str, Any]:
    headers = (
        {"Authorization": f"Bearer {existing_device_token}"}
        if existing_device_token is not None
        else {}
    )
    response = client.post(
        "/trusted/pair",
        headers=headers,
        json={"code": code, "deviceLabel": "Ordinateur de papa"},
    )
    assert response.status_code == 201
    return response.json()


def test_registration_uses_argon2_and_login_errors_do_not_enumerate(
    trusted_client: TestClient,
) -> None:
    result = register_caregiver(trusted_client)

    stored_hash = _database_scalar(
        trusted_client,
        select(CaregiverAccount.password_hash).where(
            CaregiverAccount.email == "helper@example.test"
        ),
    )
    assert stored_hash.startswith("$argon2id$")
    assert PASSWORD not in stored_hash

    wrong_password = trusted_client.post(
        "/trusted/auth/login",
        json={"email": "helper@example.test", "password": "a different password"},
    )
    unknown_account = trusted_client.post(
        "/trusted/auth/login",
        json={"email": "unknown@example.test", "password": "a different password"},
    )
    assert wrong_password.status_code == unknown_account.status_code == 401
    assert wrong_password.json() == unknown_account.json()

    login = trusted_client.post(
        "/trusted/auth/login",
        json={"email": " HELPER@example.test ", "password": PASSWORD},
    )
    assert login.status_code == 200
    assert login.json()["token"] != result["token"]
    assert trusted_client.get(
        "/trusted/auth/me",
        headers={"Authorization": f"Bearer {login.json()['token']}"},
    ).json() == {"email": "helper@example.test"}


def test_login_is_locked_after_five_failures_with_generic_error(
    trusted_client: TestClient,
) -> None:
    register_caregiver(trusted_client)
    failures = [
        trusted_client.post(
            "/trusted/auth/login",
            json={"email": "helper@example.test", "password": "incorrect password"},
        )
        for _ in range(5)
    ]
    locked_correct_password = trusted_client.post(
        "/trusted/auth/login",
        json={"email": "helper@example.test", "password": PASSWORD},
    )

    assert all(response.status_code == 401 for response in failures)
    assert locked_correct_password.status_code == 401
    assert all(response.json() == failures[0].json() for response in failures)
    assert locked_correct_password.json() == failures[0].json()


def test_registration_is_rate_limited_by_source_address(trusted_client: TestClient) -> None:
    registrations = [
        trusted_client.post(
            "/trusted/auth/register",
            json={"email": f"helper-{index}@example.test", "password": PASSWORD},
        )
        for index in range(5)
    ]
    limited = trusted_client.post(
        "/trusted/auth/register",
        json={"email": "sixth@example.test", "password": PASSWORD},
    )

    assert all(response.status_code == 201 for response in registrations)
    assert limited.status_code == 429
    assert limited.json()["detail"]["code"] == "registration_limit"


def test_session_expiry_and_logout_revoke_bearer_token(
    trusted_client: TestClient,
) -> None:
    registration = register_caregiver(trusted_client)
    token = registration["token"]
    token_digest = hashlib.sha256(token.encode()).hexdigest()

    _database_execute(
        trusted_client,
        update(CaregiverSession)
        .where(CaregiverSession.token_digest == token_digest)
        .values(expires_at=datetime.now(UTC) - timedelta(seconds=1)),
    )
    expired = trusted_client.get(
        "/trusted/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert expired.status_code == 401

    renewed = trusted_client.post(
        "/trusted/auth/login",
        json={"email": "helper@example.test", "password": PASSWORD},
    )
    new_token = renewed.json()["token"]
    logout = trusted_client.post(
        "/trusted/auth/logout",
        headers={"Authorization": f"Bearer {new_token}"},
    )
    assert logout.status_code == 204
    assert (
        trusted_client.get(
            "/trusted/auth/me",
            headers={"Authorization": f"Bearer {new_token}"},
        ).status_code
        == 401
    )


def test_invitation_is_hashed_expires_and_is_single_use(
    trusted_client: TestClient,
) -> None:
    caregiver = register_caregiver(trusted_client)
    invitation = create_invitation(trusted_client, caregiver["token"])
    paired = pair_device(trusted_client, invitation["code"])
    assert paired["deviceToken"]
    stored_digest = _database_scalar(
        trusted_client,
        select(Invitation.code_digest).where(Invitation.id == UUID(invitation["id"])),
    )
    device_digest = _database_scalar(
        trusted_client,
        select(DeviceCredential.token_digest)
        .join(TrustedContact, DeviceCredential.device_id == TrustedContact.device_id)
        .where(TrustedContact.id == UUID(paired["contact"]["id"])),
    )
    assert stored_digest != invitation["code"]
    assert device_digest != paired["deviceToken"]

    replay = trusted_client.post(
        "/trusted/pair",
        json={"code": invitation["code"], "deviceLabel": "Autre appareil"},
    )
    assert replay.status_code == 400
    assert replay.json()["detail"]["code"] == "invalid_invitation"


def test_expired_invitation_cannot_pair_device(
    trusted_client: TestClient,
) -> None:
    caregiver = register_caregiver(trusted_client)
    invitation = create_invitation(trusted_client, caregiver["token"])
    _database_execute(
        trusted_client,
        update(Invitation)
        .where(Invitation.id == UUID(invitation["id"]))
        .values(expires_at=datetime.now(UTC) - timedelta(seconds=1)),
    )

    response = trusted_client.post(
        "/trusted/pair",
        json={"code": invitation["code"], "deviceLabel": "Ordinateur"},
    )
    assert response.status_code == 400
    assert response.json()["detail"]["code"] == "invalid_invitation"


def test_pairing_is_rate_limited_after_five_invalid_codes(
    trusted_client: TestClient,
) -> None:
    caregiver = register_caregiver(trusted_client)
    invitation = create_invitation(trusted_client, caregiver["token"])
    invalid_attempts = [
        trusted_client.post(
            "/trusted/pair",
            json={"code": f"invalid-code-{index}", "deviceLabel": "Ordinateur"},
        )
        for index in range(5)
    ]
    blocked_valid_code = trusted_client.post(
        "/trusted/pair",
        json={"code": invitation["code"], "deviceLabel": "Ordinateur"},
    )

    assert all(response.status_code == 400 for response in invalid_attempts)
    assert blocked_valid_code.status_code == 429
    assert blocked_valid_code.json()["detail"]["code"] == "pairing_rate_limited"


def test_add_multiple_contacts_remove_one_and_revoke_device(
    trusted_client: TestClient,
) -> None:
    first_caregiver = register_caregiver(trusted_client, "first@example.test")
    first_invitation = create_invitation(trusted_client, first_caregiver["token"])
    first_pairing = pair_device(trusted_client, first_invitation["code"])
    device_token = first_pairing["deviceToken"]

    second_caregiver = register_caregiver(trusted_client, "second@example.test")
    second_invitation = create_invitation(trusted_client, second_caregiver["token"])
    second_pairing = pair_device(trusted_client, second_invitation["code"], device_token)
    assert second_pairing["deviceToken"] is None

    headers = {"Authorization": f"Bearer {device_token}"}
    contacts = trusted_client.get("/trusted/contacts", headers=headers)
    assert {contact["email"] for contact in contacts.json()} == {
        "first@example.test",
        "second@example.test",
    }

    removed = trusted_client.delete(
        f"/trusted/contacts/{first_pairing['contact']['id']}",
        headers=headers,
    )
    assert removed.status_code == 204
    remaining = trusted_client.get("/trusted/contacts", headers=headers)
    assert [contact["email"] for contact in remaining.json()] == ["second@example.test"]

    revoked = trusted_client.post("/trusted/device/revoke", headers=headers)
    assert revoked.status_code == 204
    assert trusted_client.get("/trusted/contacts", headers=headers).status_code == 401


def test_help_requests_enforce_one_active_request_and_five_per_hour(
    trusted_client: TestClient,
) -> None:
    caregiver = register_caregiver(trusted_client)
    invitation = create_invitation(trusted_client, caregiver["token"])
    pairing = pair_device(trusted_client, invitation["code"])
    headers = {"Authorization": f"Bearer {pairing['deviceToken']}"}

    first = trusted_client.post("/trusted/help-requests", headers=headers)
    assert first.status_code == 201
    overlapping = trusted_client.post("/trusted/help-requests", headers=headers)
    assert overlapping.status_code == 409
    assert overlapping.json()["detail"]["code"] == "request_already_active"

    for request_index in range(5):
        response = (
            first
            if request_index == 0
            else trusted_client.post("/trusted/help-requests", headers=headers)
        )
        if request_index:
            assert response.status_code == 201
        cancelled = trusted_client.post(
            f"/trusted/help-requests/{response.json()['id']}/cancel",
            headers=headers,
        )
        assert cancelled.status_code == 204

    limited = trusted_client.post("/trusted/help-requests", headers=headers)
    assert limited.status_code == 429
    assert limited.json()["detail"]["code"] == "request_limit"


def test_help_request_requires_a_trusted_contact(trusted_client: TestClient) -> None:
    caregiver = register_caregiver(trusted_client)
    invitation = create_invitation(trusted_client, caregiver["token"])
    pairing = pair_device(trusted_client, invitation["code"])
    headers = {"Authorization": f"Bearer {pairing['deviceToken']}"}
    trusted_client.delete(
        f"/trusted/contacts/{pairing['contact']['id']}",
        headers=headers,
    )

    response = trusted_client.post("/trusted/help-requests", headers=headers)
    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "no_trusted_contacts"


def test_websocket_authenticates_notifies_accepts_and_delivers_session_code(
    trusted_client: TestClient,
) -> None:
    caregiver = register_caregiver(trusted_client)
    invitation = create_invitation(trusted_client, caregiver["token"])
    pairing = pair_device(trusted_client, invitation["code"])
    device_token = pairing["deviceToken"]
    help_request = trusted_client.post(
        "/trusted/help-requests",
        headers={"Authorization": f"Bearer {device_token}"},
    ).json()

    with trusted_client.websocket_connect("/trusted/ws") as caregiver_socket:
        caregiver_socket.send_json({"role": "caregiver", "token": caregiver["token"]})
        assert caregiver_socket.receive_json()["type"] == "authenticated"
        notification = caregiver_socket.receive_json()
        assert notification["type"] == "help_request"
        assert notification["requestId"] == help_request["id"]

        with trusted_client.websocket_connect("/trusted/ws") as device_socket:
            device_socket.send_json({"role": "device", "token": device_token})
            assert device_socket.receive_json()["type"] == "authenticated"

            caregiver_socket.send_json({"type": "accept", "requestId": help_request["id"]})
            accepted = caregiver_socket.receive_json()
            assert accepted == {
                "type": "accepted",
                "requestId": help_request["id"],
            }
            assert device_socket.receive_json()["type"] == "request_accepted"

            attached = trusted_client.post(
                f"/trusted/help-requests/{help_request['id']}/session-code",
                headers={"Authorization": f"Bearer {device_token}"},
                json={"code": "123456"},
            )
            assert attached.status_code == 204
            ready = caregiver_socket.receive_json()
            assert ready == {
                "type": "session_ready",
                "requestId": help_request["id"],
                "code": "123456",
                "caregiverEmail": caregiver["email"],
            }


def test_websocket_rejects_untrusted_origins_and_invalid_tokens(
    trusted_client: TestClient,
) -> None:
    with (
        pytest.raises(WebSocketDisconnect),
        trusted_client.websocket_connect(
            "/trusted/ws",
            headers={"origin": "https://untrusted.example"},
        ),
    ):
        pass

    with trusted_client.websocket_connect("/trusted/ws") as socket:
        socket.send_json({"role": "caregiver", "token": "not-a-valid-token"})
        response = socket.receive_json()
        assert response["code"] == "authentication_required"
        with pytest.raises(WebSocketDisconnect):
            socket.receive_json()


def test_websocket_rejects_oversized_authentication_message(
    trusted_client: TestClient,
) -> None:
    with trusted_client.websocket_connect("/trusted/ws") as socket:
        socket.send_text('{"role":"device","token":"' + ("x" * 5000) + '"}')
        with pytest.raises(WebSocketDisconnect):
            socket.receive_json()


def test_only_first_trusted_caregiver_can_accept_request(
    trusted_client: TestClient,
) -> None:
    first = register_caregiver(trusted_client, "first@example.test")
    second = register_caregiver(trusted_client, "second@example.test")
    invitation_one = create_invitation(trusted_client, first["token"])
    pairing = pair_device(trusted_client, invitation_one["code"])
    invitation_two = create_invitation(trusted_client, second["token"])
    pair_device(trusted_client, invitation_two["code"], pairing["deviceToken"])
    help_request = trusted_client.post(
        "/trusted/help-requests",
        headers={"Authorization": f"Bearer {pairing['deviceToken']}"},
    ).json()

    with trusted_client.websocket_connect("/trusted/ws") as first_socket:
        first_socket.send_json({"role": "caregiver", "token": first["token"]})
        assert first_socket.receive_json()["type"] == "authenticated"
        assert first_socket.receive_json()["type"] == "help_request"
        with trusted_client.websocket_connect("/trusted/ws") as second_socket:
            second_socket.send_json({"role": "caregiver", "token": second["token"]})
            assert second_socket.receive_json()["type"] == "authenticated"
            assert second_socket.receive_json()["type"] == "help_request"

            first_socket.send_json({"type": "accept", "requestId": help_request["id"]})
            second_socket.send_json({"type": "accept", "requestId": help_request["id"]})
            first_result = first_socket.receive_json()
            second_result = second_socket.receive_json()

    assert {first_result["type"], second_result["type"]} == {"accepted", "error"}
    rejected = first_result if first_result["type"] == "error" else second_result
    assert rejected["code"] == "request_unavailable"
