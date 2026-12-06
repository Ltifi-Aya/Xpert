from __future__ import annotations

import asyncio
import os
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.pool import NullPool

from xpert_backend.main import app
from xpert_backend.models import Base
from xpert_backend.services.trusted_contacts_database import TrustedContactsDatabase


@pytest.fixture
def trusted_client(tmp_path: Path) -> Iterator[TestClient]:
    previous_database = app.state.trusted_contacts_database
    previous_sessions = app.state.trusted_contacts_sessions
    configured_url = os.getenv("XPERT_TEST_DATABASE_URL", "").strip()
    if configured_url:
        test_url = make_url(configured_url)
        if (
            test_url.get_backend_name() != "postgresql"
            or test_url.database != "xpert_test"
            or test_url.host not in {"localhost", "127.0.0.1", "::1", "postgres"}
        ):
            raise RuntimeError(
                "XPERT_TEST_DATABASE_URL must point to a local PostgreSQL database named xpert_test."
            )
        database_url = configured_url
    else:
        database_path = (tmp_path / "trusted-contacts.sqlite3").as_posix()
        database_url = f"sqlite+aiosqlite:///{database_path}"
    database = TrustedContactsDatabase(database_url, poolclass=NullPool)
    app.state.trusted_contacts_database = database
    app.state.trusted_contacts_sessions = database.sessions

    async def prepare_database() -> None:
        async with database.engine.begin() as connection:
            if configured_url:
                try:
                    revision = await connection.scalar(
                        text("SELECT version_num FROM alembic_version")
                    )
                except ProgrammingError as error:
                    raise RuntimeError(
                        "Run `alembic upgrade head` before testing against PostgreSQL."
                    ) from error
                if revision is None:
                    raise RuntimeError("PostgreSQL test database has no applied Alembic revision.")
                await connection.execute(
                    text(
                        "TRUNCATE TABLE help_requests, trusted_contacts, invitations, "
                        "device_credentials, caregiver_sessions, login_attempts, "
                        "assisted_devices, caregiver_accounts RESTART IDENTITY CASCADE"
                    )
                )
            else:
                await connection.run_sync(Base.metadata.create_all)

    try:
        asyncio.run(prepare_database())
        with TestClient(app) as client:
            yield client
    finally:
        asyncio.run(database.close())
        app.state.trusted_contacts_database = previous_database
        app.state.trusted_contacts_sessions = previous_sessions
