"""FastAPI application for Xpert's local assistance signalling service."""

from fastapi import FastAPI
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.requests import Request
from fastapi.responses import JSONResponse, Response

from xpert_backend.api.assistant import router as assistant_router
from xpert_backend.api.sessions import router as sessions_router
from xpert_backend.services.assistant import daily_question_limit
from xpert_backend.services.daily_question_limit import DailyQuestionLimiter
from xpert_backend.services.session_codes import SessionRegistry

app = FastAPI(title="Xpert local assistance backend")
app.state.session_registry = SessionRegistry()
app.state.assistant_daily_limiter = DailyQuestionLimiter(daily_question_limit())
app.include_router(sessions_router)
app.include_router(assistant_router)


@app.exception_handler(RequestValidationError)
async def assistant_validation_error(
    request: Request, error: RequestValidationError
) -> Response:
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
