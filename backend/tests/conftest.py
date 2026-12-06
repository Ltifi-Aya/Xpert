from __future__ import annotations

import asyncio
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from xpert_backend.main import app
from xpert_backend.models import Base
from xpert_backend.services.trusted_contacts_database import TrustedContactsDatabase


@pytest.fixture
def trusted_client(tmp_path: Path) -> Iterator[TestClient]:
    previous_database = app.state.trusted_contacts_database
    previous_sessions = app.state.trusted_contacts_sessions
    database_path = (tmp_path / "trusted-contacts.sqlite3").as_posix()
    database = TrustedContactsDatabase(f"sqlite+aiosqlite:///{database_path}")
    app.state.trusted_contacts_database = database
    app.state.trusted_contacts_sessions = database.sessions

    async def create_schema() -> None:
        async with database.engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)

    asyncio.run(create_schema())
    try:
        with TestClient(app) as client:
            yield client
    finally:
        asyncio.run(database.close())
        app.state.trusted_contacts_database = previous_database
        app.state.trusted_contacts_sessions = previous_sessions
