"""POST /api/capture-sessions/{id}/telemetry: the phone's position. LAN-reachable, secret required."""

from __future__ import annotations

import sqlite3
from datetime import datetime

from fastapi import APIRouter, Depends, Header, HTTPException, Response

from app import session_store
from app.deps import get_db, get_now
from app.schemas import TelemetryIn

router = APIRouter(prefix="/api/capture-sessions")

PHONE_SECRET_HEADER = "X-Phone-Secret"


def phone_refused() -> HTTPException:
    # One message for a wrong secret, an unknown session and an ended session: say nothing extra.
    return HTTPException(
        403, detail={"code": "forbidden", "message": "This phone is not allowed to send to this session."}
    )


@router.post("/{session_id}/telemetry", status_code=204)
def post_telemetry(
    session_id: str,
    point: TelemetryIn,
    phone_secret: str | None = Header(None, alias=PHONE_SECRET_HEADER),
    db: sqlite3.Connection = Depends(get_db),
    now: datetime = Depends(get_now),
) -> Response:
    if not session_store.phone_secret_is_valid(db, session_id, phone_secret):
        raise phone_refused()
    session_store.store_telemetry(db, now, session_id, point)
    return Response(status_code=204)
