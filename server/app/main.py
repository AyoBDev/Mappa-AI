"""FastAPI application factory."""

from __future__ import annotations

import logging
import threading
import uuid
from collections.abc import Callable
from contextlib import asynccontextmanager
from datetime import UTC, datetime

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import Settings
from app.db import create_schema, get_connection
from app.routes import ask, demo, domain_packs, evidence, health, observations, sessions, signalling, telemetry, vision
from app.schemas import ErrorBody, ErrorDetail
from app.seed import seed_demo_data
from app.signalling import SignalHub
from app.vision.adapter import VisionAdapter, create_adapter

REQUEST_ID_HEADER = "X-Request-ID"
logger = logging.getLogger("mappa")

DEFAULT_ERROR_CODES = {
    400: "bad_request",
    403: "forbidden",
    404: "not_found",
    409: "conflict",
    422: "validation_error",
    429: "busy",
}


def utc_now() -> datetime:
    return datetime.now(UTC)


def _request_id(request: Request) -> str:
    return getattr(request.state, "request_id", None) or str(uuid.uuid4())


def error_response(request: Request, status_code: int, code: str, message: str) -> JSONResponse:
    request_id = _request_id(request)
    body = ErrorBody(error=ErrorDetail(code=code, message=message, request_id=request_id))
    return JSONResponse(
        status_code=status_code,
        content=body.model_dump(by_alias=True),
        headers={REQUEST_ID_HEADER: request_id},
    )


def _register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(StarletteHTTPException)
    async def handle_http_error(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        if isinstance(exc.detail, dict):
            code = exc.detail.get("code", DEFAULT_ERROR_CODES.get(exc.status_code, "error"))
            message = exc.detail.get("message", "Request failed.")
        else:
            code = DEFAULT_ERROR_CODES.get(exc.status_code, "error")
            message = str(exc.detail)
        return error_response(request, exc.status_code, code, message)

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
        fields = ", ".join(
            ".".join(str(part) for part in error["loc"] if part != "body") for error in exc.errors()
        )
        return error_response(request, 422, "validation_error", f"Invalid request: {fields}")

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled error", exc_info=exc)
        return error_response(request, 500, "internal_error", "Something went wrong on the server.")


def _register_request_id_middleware(app: FastAPI) -> None:
    @app.middleware("http")
    async def add_request_id(request: Request, call_next):
        request.state.request_id = request.headers.get(REQUEST_ID_HEADER) or str(uuid.uuid4())
        response = await call_next(request)
        response.headers[REQUEST_ID_HEADER] = request.state.request_id
        return response


def _prepare_storage(settings: Settings, clock: Callable[[], datetime]) -> None:
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    settings.evidence_dir.mkdir(parents=True, exist_ok=True)
    connection = get_connection(settings.db_path)
    try:
        create_schema(connection)
        if settings.seed_on_startup:
            seed_demo_data(connection, settings.evidence_dir, clock(), settings.demo_photos_dir)
    finally:
        connection.close()


def create_app(
    settings: Settings | None = None,
    clock: Callable[[], datetime] | None = None,
    vision_adapter: VisionAdapter | None = None,
) -> FastAPI:
    settings = settings or Settings.from_env()
    clock = clock or utc_now
    adapter = vision_adapter or create_adapter(settings)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        _prepare_storage(settings, clock)
        adapter.start()
        yield

    app = FastAPI(title="Mappa", lifespan=lifespan)
    app.state.settings = settings
    app.state.clock = clock
    app.state.adapter = adapter
    app.state.inference_lock = threading.Lock()
    app.state.signal_hub = SignalHub()
    _register_request_id_middleware(app)
    _register_error_handlers(app)
    app.include_router(observations.router)
    app.include_router(vision.router)
    app.include_router(vision.public_router)
    app.include_router(ask.router)
    app.include_router(ask.public_router)
    app.include_router(demo.router)
    app.include_router(evidence.router)
    app.include_router(domain_packs.router)
    app.include_router(health.router)
    app.include_router(sessions.router)
    app.include_router(telemetry.router)
    app.include_router(signalling.router)
    return app


# Uvicorn entry point: `uvicorn app.main:app`. Built lazily so importing this module in
# tests never loads a model.
def __getattr__(name: str):
    if name == "app":
        return create_app()
    raise AttributeError(name)
