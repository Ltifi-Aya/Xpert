"""FastAPI application for Xpert's local assistance signalling service."""

from fastapi import FastAPI

from xpert_backend.api.sessions import router as sessions_router
from xpert_backend.services.session_codes import SessionRegistry

app = FastAPI(title="Xpert local assistance backend")
app.state.session_registry = SessionRegistry()
app.include_router(sessions_router)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
