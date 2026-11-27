"""Application factory."""

import logging
from functools import partial

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.api.routes import analysis, health, reports, sites
from app.core.cache import TTLCache
from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.db.connection import mysql_connect
from app.repositories.site_repository import SiteRepository
from app.services.analysis_service import AnalysisService
from app.services.site_service import SiteService

logger = logging.getLogger(__name__)


def _error(status: int, code: str, message: str, details: list | None = None):
    """Every error response shares this shape."""
    return JSONResponse(
        {"error": {"code": code, "message": message, "details": details or []}},
        status_code=status,
    )


def create_app(settings: Settings | None = None) -> FastAPI:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    settings = settings or get_settings()
    app = FastAPI(
        title="Solar Panel Site Analyzer API",
        version="1.0.0",
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        redoc_url=None,
    )

    connect = partial(mysql_connect, settings)
    cache = TTLCache(settings.cache_ttl_seconds)
    app.state.settings = settings
    app.state.connect = connect
    app.state.site_service = SiteService(connect, SiteRepository, cache)
    app.state.analysis_service = AnalysisService(connect, SiteRepository, cache)

    app.add_middleware(GZipMiddleware, minimum_size=1000)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "X-API-Key"],
        expose_headers=["Content-Disposition"],
    )

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        return response

    @app.exception_handler(AppError)
    async def app_error(_: Request, exc: AppError):
        return _error(exc.status_code, exc.code, exc.message, exc.details)

    @app.exception_handler(RequestValidationError)
    async def request_error(_: Request, exc: RequestValidationError):
        details = [f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in exc.errors()]
        return _error(422, "validation_error", "Request validation failed", details)

    @app.exception_handler(HTTPException)
    async def http_error(_: Request, exc: HTTPException):
        return _error(exc.status_code, "http_error", str(exc.detail))

    @app.exception_handler(Exception)
    async def unexpected_error(_: Request, exc: Exception):
        logger.error("Unhandled error", exc_info=exc)
        return _error(500, "internal_error", "An unexpected error occurred")

    for module in (sites, analysis, reports, health):
        app.include_router(module.router, prefix="/api")
    return app


app = create_app()
