from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from xpert_backend.api.router import router
from xpert_backend.services.session_codes import SessionCodeStore
from xpert_backend.settings import Settings


def create_app(
    settings: Settings | None = None,
    session_code_store: SessionCodeStore | None = None,
) -> FastAPI:
    configured = settings or Settings()
    app = FastAPI(title="Xpert Backend", version="0.1.0")
    app.state.environment = configured.environment
    app.state.session_code_store = session_code_store or SessionCodeStore(
        ttl_seconds=configured.session_code_ttl_seconds,
        max_attempts=configured.session_code_max_attempts,
    )
    app.include_router(router)

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(
        _request: Request, _error: RequestValidationError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content={"detail": "La requête est invalide."},
        )

    return app


app = create_app()
