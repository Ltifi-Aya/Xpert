from fastapi import APIRouter

from xpert_backend.api.health import router as health_router
from xpert_backend.api.sessions import router as sessions_router

router = APIRouter()
router.include_router(health_router)
router.include_router(sessions_router)
