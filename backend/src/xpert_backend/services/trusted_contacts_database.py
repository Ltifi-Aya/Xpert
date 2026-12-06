"""Database configuration for caregiver accounts and trusted devices."""

from __future__ import annotations

import os
from collections.abc import AsyncIterator

from fastapi import HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import Pool


class TrustedContactsDatabase:
    def __init__(self, url: str, *, poolclass: type[Pool] | None = None) -> None:
        if poolclass is not None:
            self.engine = create_async_engine(url, pool_pre_ping=True, poolclass=poolclass)
        else:
            self.engine = create_async_engine(url, pool_pre_ping=True)
        self.sessions = async_sessionmaker(self.engine, expire_on_commit=False)

    async def close(self) -> None:
        await self.engine.dispose()


async def get_database_session(request: Request) -> AsyncIterator[AsyncSession]:
    sessions: async_sessionmaker[AsyncSession] | None = getattr(
        request.app.state, "trusted_contacts_sessions", None
    )
    if sessions is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "database_unavailable",
                "message": "Le service des proches n’est pas configuré. Réessayez plus tard.",
            },
        )
    async with sessions() as session:
        yield session


def database_from_environment() -> TrustedContactsDatabase | None:
    url = os.getenv("DATABASE_URL", "").strip()
    if not url:
        return None
    if not url.startswith(("postgresql+asyncpg://", "sqlite+aiosqlite://")):
        raise ValueError("DATABASE_URL must use PostgreSQL or SQLite with an async driver.")
    return TrustedContactsDatabase(url)
