import logging

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app.db.connection import transaction

router = APIRouter(tags=["health"])
logger = logging.getLogger(__name__)


@router.get("/health")
def health(request: Request):
    """Readiness check, including database connectivity."""
    try:
        with transaction(request.app.state.connect) as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except Exception:
        logger.exception("Database health check failed")
        return JSONResponse({"status": "unavailable", "database": "down"}, status_code=503)
    return {"status": "ok", "database": "up"}
