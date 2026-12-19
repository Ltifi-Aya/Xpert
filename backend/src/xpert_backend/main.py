"""FastAPI application for Xpert's local assistance signalling service."""

import os
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.requests import Request
from fastapi.responses import JSONResponse, Response
from psycopg import Error as PsycopgError
from psycopg_pool import AsyncConnectionPool, PoolTimeout

from xpert_backend.api.assistant import router as assistant_router
from xpert_backend.api.feedback import router as feedback_router
from xpert_backend.api.sessions import router as sessions_router
from xpert_backend.services.assistant import daily_question_limit
from xpert_backend.services.daily_question_limit import DailyQuestionLimiter
from xpert_backend.services.session_codes import SessionRegistry

FEEDBACK_SCHEMA = """
CREATE TABLE IF NOT EXISTS xpert_feedback (
    rating TEXT NOT NULL CHECK (rating IN ('positive', 'neutral', 'negative')),
    comment TEXT NOT NULL,
    screen TEXT NOT NULL CHECK (
        screen IN (
            'home', 'documents', 'meetings', 'timezones', 'computer',
            'guides', 'assistant', 'security', 'settings', 'help', 'onboarding'
        )
    ),
    app_version TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    consented_at TIMESTAMPTZ NOT NULL
)
"""


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncGenerator[None, None]:
    database_url = os.environ.get("FEEDBACK_DATABASE_URL", "").strip()
    pool: AsyncConnectionPool | None = None
    if database_url:
        pool = AsyncConnectionPool(conninfo=database_url, open=False, min_size=1, max_size=5)
        try:
            await pool.open(wait=True)
            async with pool.connection() as connection:
                await connection.execute(FEEDBACK_SCHEMA)
                await connection.commit()
        except (PsycopgError, PoolTimeout) as error:
            await pool.close()
            raise RuntimeError("The feedback PostgreSQL database is unavailable.") from error
    application.state.feedback_pool = pool
    try:
        yield
    finally:
        if pool is not None:
            await pool.close()


app = FastAPI(title="Xpert local assistance backend", lifespan=lifespan)
app.state.session_registry = SessionRegistry()
app.state.assistant_daily_limiter = DailyQuestionLimiter(daily_question_limit())
app.include_router(sessions_router)
app.include_router(assistant_router)
app.include_router(feedback_router)


@app.exception_handler(RequestValidationError)
async def assistant_validation_error(request: Request, error: RequestValidationError) -> Response:
    if request.url.path.startswith("/assistant/"):
        return JSONResponse(
            status_code=422,
            content={
                "detail": {
                    "code": "invalid_request",
                    "message": "La question ou la conversation ne respecte pas le format attendu.",
                }
            },
        )
    if request.url.path == "/feedback":
        return JSONResponse(
            status_code=422,
            content={
                "detail": {
                    "code": "invalid_feedback",
                    "message": "Vérifiez votre avis, l’écran concerné, la version de Xpert et votre consentement.",
                }
            },
        )
    return await request_validation_exception_handler(request, error)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
