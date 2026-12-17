"""FastAPI application factory for Manual Watchtower."""

from __future__ import annotations

import uuid
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import REPO_ROOT, get_settings
from app.routers import (
    attendance,
    auth,
    calendar,
    expenses,
    imports,
    inspector,
    intelligence,
    maintenance,
)
from app.routers import settings as settings_router

API_PREFIX = "/api/v1"
FRONTEND_DIST = REPO_ROOT / "frontend" / "dist"


def _run_migrations() -> None:
    settings = get_settings()
    settings.db_file.parent.mkdir(parents=True, exist_ok=True)
    from alembic import command
    from alembic.config import Config

    cfg = Config(str(REPO_ROOT / "backend" / "alembic.ini"))
    cfg.set_main_option("script_location", str(REPO_ROOT / "backend" / "migrations"))
    command.upgrade(cfg, "head")


@asynccontextmanager
async def lifespan(_app: FastAPI):  # type: ignore[no-untyped-def]
    _run_migrations()
    yield


def _error(
    code: str, message: str, status: int, details: Any = None, request_id: str | None = None
) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={
            "error": {
                "code": code,
                "message": message,
                "details": details,
                "request_id": request_id or uuid.uuid4().hex,
            }
        },
    )


def create_app() -> FastAPI:
    app = FastAPI(title="Manual Watchtower", version="0.1.0", lifespan=lifespan)
    settings = get_settings()
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.dev_origin],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(HTTPException)
    async def http_exc(request: Request, exc: HTTPException) -> JSONResponse:
        code = {
            400: "BAD_REQUEST",
            401: "UNAUTHENTICATED",
            403: "FORBIDDEN",
            404: "NOT_FOUND",
            409: "CONFLICT",
            413: "FILE_TOO_LARGE",
            422: "VALIDATION_ERROR",
            429: "RATE_LIMITED",
        }.get(exc.status_code, "ERROR")
        return _error(
            code, str(exc.detail), exc.status_code, request_id=request.headers.get("x-request-id")
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exc(request: Request, exc: RequestValidationError) -> JSONResponse:
        details = [
            {"field": ".".join(str(p) for p in e.get("loc", [])[1:]), "message": e.get("msg", "")}
            for e in exc.errors()
        ]
        return _error("VALIDATION_ERROR", "Request validation failed", 422, details)

    @app.exception_handler(Exception)
    async def unhandled_exc(request: Request, exc: Exception) -> JSONResponse:
        return _error(
            "INTERNAL_ERROR",
            "An unexpected error occurred",
            500,
            request_id=request.headers.get("x-request-id"),
        )

    @app.get(f"{API_PREFIX}/health")
    def health() -> dict[str, str]:
        return {"status": "ok", "version": "0.1.0"}

    for r in (
        auth.router,
        settings_router.router,
        attendance.router,
        intelligence.router,
        expenses.router,
        calendar.router,
        imports.router,
        inspector.router,
        maintenance.router,
    ):
        app.include_router(r, prefix=API_PREFIX)

    if FRONTEND_DIST.exists():
        assets = FRONTEND_DIST / "assets"
        if assets.exists():
            app.mount("/assets", StaticFiles(directory=assets), name="assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def spa(full_path: str) -> Any:
            if full_path.startswith("api/"):
                raise HTTPException(404, detail="Not found")
            candidate = (FRONTEND_DIST / full_path).resolve()
            if full_path and candidate.is_file() and FRONTEND_DIST.resolve() in candidate.parents:
                return FileResponse(candidate)
            return FileResponse(FRONTEND_DIST / "index.html")

    return app


app = create_app()
