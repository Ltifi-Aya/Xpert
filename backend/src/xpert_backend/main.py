"""FastAPI application for Xpert's local assistance signalling service."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.requests import Request
from fastapi.responses import JSONResponse, Response

from xpert_backend.api.assistant import router as assistant_router
from xpert_backend.api.sessions import router as sessions_router
from xpert_backend.api.trusted_contacts import router as trusted_contacts_router
from xpert_backend.services.assistant import daily_question_limit
from xpert_backend.services.daily_question_limit import DailyQuestionLimiter
from xpert_backend.services.session_codes import SessionRegistry
from xpert_backend.services.trusted_contacts_database import database_from_environment


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncIterator[None]:
    yield
    database = application.state.trusted_contacts_database
    if database is not None:
        await database.close()


app = FastAPI(title="Xpert local assistance backend", lifespan=lifespan)
app.state.session_registry = SessionRegistry()
app.state.assistant_daily_limiter = DailyQuestionLimiter(daily_question_limit())
app.state.trusted_contacts_database = database_from_environment()
app.state.trusted_contacts_sessions = (
    app.state.trusted_contacts_database.sessions
    if app.state.trusted_contacts_database is not None
    else None
)
app.include_router(sessions_router)
app.include_router(assistant_router)
app.include_router(trusted_contacts_router)


@app.exception_handler(RequestValidationError)
async def assistant_validation_error(request: Request, error: RequestValidationError) -> Response:
    if request.url.path.startswith("/trusted/"):
        return JSONResponse(
            status_code=422,
            content={
                "detail": {
                    "code": "invalid_request",
                    "message": "Les informations saisies ne respectent pas le format attendu. Vérifiez-les et réessayez.",
                }
            },
        )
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
    return await request_validation_exception_handler(request, error)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
