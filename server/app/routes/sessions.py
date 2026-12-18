"""Capture sessions: create and pair (phone), read and end (reviewer)."""

from __future__ import annotations

import sqlite3
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request

from app import session_store
from app.config import Settings
from app.deps import get_db, get_now, get_settings
from app.schemas import CaptureSessionCreated, CaptureSessionStatus, PairRequest, PairResult
from app.security import require_reviewer

router = APIRouter(prefix="/api/capture-sessions")

CAPTURE_PATH = "/capture"


def not_found() -> HTTPException:
    return HTTPException(404, detail={"code": "not_found", "message": "Capture session not found."})


def app_base_url(request: Request, settings: Settings) -> str:
    """PUBLIC_APP_URL when set (scripts/dev.sh sets it); else the address this request used."""
    if settings.public_app_url:
        return settings.public_app_url.rstrip("/")
    scheme = request.headers.get("x-forwarded-proto") or request.url.scheme
    host = request.headers.get("host") or request.url.netloc
    return f"{scheme}://{host}"


@router.post(
    "",
    response_model=CaptureSessionCreated,
    response_model_by_alias=True,
    dependencies=[Depends(require_reviewer)],
)
def create_capture_session(
    request: Request,
    db: sqlite3.Connection = Depends(get_db),
    settings: Settings = Depends(get_settings),
    now: datetime = Depends(get_now),
) -> CaptureSessionCreated:
    created = session_store.create_session(db, now, settings.pairing_ttl_minutes)
    return CaptureSessionCreated(
        session_id=created.session_id,
        pairing_url=f"{app_base_url(request, settings)}{CAPTURE_PATH}/{created.token}",
        pairing_code=created.code,
        expires_at=created.expires_at.isoformat(),
    )


@router.post(
    "/prerecorded",
    response_model=CaptureSessionStatus,
    response_model_by_alias=True,
    dependencies=[Depends(require_reviewer)],
)
def create_prerecorded_capture_session(
    db: sqlite3.Connection = Depends(get_db),
    now: datetime = Depends(get_now),
) -> CaptureSessionStatus:
    """Start a session for the prerecorded demo clip (Block G); the clip is played by the laptop's browser."""
    session_id = session_store.create_prerecorded_session(db, now)
    return session_store.session_status(db, session_id)


@router.post("/pair", response_model=PairResult, response_model_by_alias=True)
def pair_capture_session(
    body: PairRequest,
    db: sqlite3.Connection = Depends(get_db),
    now: datetime = Depends(get_now),
) -> PairResult:
    return session_store.pair_phone(db, now, body)


@router.get(
    "/{session_id}",
    response_model=CaptureSessionStatus,
    response_model_by_alias=True,
    dependencies=[Depends(require_reviewer)],
)
def get_capture_session(session_id: str, db: sqlite3.Connection = Depends(get_db)) -> CaptureSessionStatus:
    status = session_store.session_status(db, session_id)
    if status is None:
        raise not_found()
    return status


@router.post(
    "/{session_id}/end",
    response_model=CaptureSessionStatus,
    response_model_by_alias=True,
    dependencies=[Depends(require_reviewer)],
)
async def end_capture_session(
    session_id: str,
    request: Request,
    db: sqlite3.Connection = Depends(get_db),
    now: datetime = Depends(get_now),
) -> CaptureSessionStatus:
    if not session_store.end_session(db, now, session_id):
        raise not_found()
    await request.app.state.signal_hub.close_session(session_id)
    return session_store.session_status(db, session_id)
