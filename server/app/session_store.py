"""Capture-session rules: create, pair, end, read, and the phone-secret check.

Only hashes of the pairing token, the pairing code and the phone secret are stored.
"""

from __future__ import annotations

import hmac
import sqlite3
import uuid
from datetime import datetime, timedelta

from fastapi import HTTPException

from app.schemas import CaptureSessionStatus, PairRequest, PairResult, TelemetryIn, TelemetryPoint
from app.security import hash_secret, new_pairing_code, new_token

PAIRING_FAILURE_LIMIT = 5
DEFAULT_TRANSPORT = "webrtc_local"
PRERECORDED_TRANSPORT = "prerecorded"
PRERECORDED_DEVICE_LABEL = "Prerecorded clip"
EXPIRED_MESSAGE = "This link has expired. Ask for a new code."
INVALID_MESSAGE = "That code or link is not valid."


class CreatedSession:
    def __init__(self, session_id: str, token: str, code: str, expires_at: datetime) -> None:
        self.session_id = session_id
        self.token = token
        self.code = code
        self.expires_at = expires_at


def _error(status_code: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code, detail={"code": code, "message": message})


def create_session(db: sqlite3.Connection, now: datetime, ttl_minutes: int) -> CreatedSession:
    session_id = str(uuid.uuid4())
    token = new_token()
    code = new_pairing_code()
    expires_at = now + timedelta(minutes=ttl_minutes)
    db.execute(
        "INSERT INTO capture_sessions (id, pairing_token_hash, pairing_code_hash, pairing_expires_at, "
        "failed_pair_attempts, status, created_at) VALUES (?, ?, ?, ?, 0, 'created', ?)",
        (session_id, hash_secret(token), hash_secret(code), expires_at.isoformat(), now.isoformat()),
    )
    db.commit()
    return CreatedSession(session_id, token, code, expires_at)


def create_prerecorded_session(db: sqlite3.Connection, now: datetime) -> str:
    """A session for the demo clip: running at once, no pairing, and no secret a phone could use.

    With no phone secret hash, no phone can send telemetry or join its signalling.
    """
    session_id = str(uuid.uuid4())
    db.execute(
        "INSERT INTO capture_sessions (id, status, transport, device_label, created_at, started_at) "
        "VALUES (?, 'paired', ?, ?, ?, ?)",
        (session_id, PRERECORDED_TRANSPORT, PRERECORDED_DEVICE_LABEL, now.isoformat(), now.isoformat()),
    )
    db.commit()
    return session_id


def get_session_row(db: sqlite3.Connection, session_id: str) -> sqlite3.Row | None:
    return db.execute("SELECT * FROM capture_sessions WHERE id = ?", (session_id,)).fetchone()


def _find_for_pairing(db: sqlite3.Connection, request: PairRequest) -> sqlite3.Row | None:
    column, secret = (
        ("pairing_token_hash", request.token) if request.token else ("pairing_code_hash", request.code)
    )
    # Prefer a session that can still be paired; codes can repeat across old sessions.
    return db.execute(
        f"SELECT * FROM capture_sessions WHERE {column} = ? "
        "ORDER BY (status = 'created') DESC, created_at DESC LIMIT 1",
        (hash_secret(secret or ""),),
    ).fetchone()


def _latest_open_session(db: sqlite3.Connection, now: datetime) -> sqlite3.Row | None:
    return db.execute(
        "SELECT * FROM capture_sessions WHERE status = 'created' AND pairing_expires_at > ? "
        "ORDER BY created_at DESC LIMIT 1",
        (now.isoformat(),),
    ).fetchone()


def _record_failed_attempt(db: sqlite3.Connection, now: datetime) -> None:
    """A wrong code cannot be tied to a session, so it counts against the newest open one."""
    session = _latest_open_session(db, now)
    if session is None:
        return
    attempts = (session["failed_pair_attempts"] or 0) + 1
    status = "failed" if attempts >= PAIRING_FAILURE_LIMIT else session["status"]
    db.execute(
        "UPDATE capture_sessions SET failed_pair_attempts = ?, status = ? WHERE id = ?",
        (attempts, status, session["id"]),
    )
    db.commit()


def _can_still_pair(row: sqlite3.Row, now: datetime) -> bool:
    return (
        row["status"] == "created"
        and row["pairing_used_at"] is None
        and datetime.fromisoformat(row["pairing_expires_at"]) > now
    )


def pair_phone(db: sqlite3.Connection, now: datetime, request: PairRequest) -> PairResult:
    row = _find_for_pairing(db, request)
    if row is None:
        if request.code:
            _record_failed_attempt(db, now)
        raise _error(404, "invalid_pairing", INVALID_MESSAGE)
    if not _can_still_pair(row, now):
        raise _error(410, "pairing_expired", EXPIRED_MESSAGE)

    phone_secret = new_token()
    claimed = db.execute(
        "UPDATE capture_sessions SET status = 'paired', pairing_used_at = ?, started_at = ?, "
        "phone_secret_hash = ?, device_label = ?, transport = ? "
        "WHERE id = ? AND status = 'created' AND pairing_used_at IS NULL",
        (now.isoformat(), now.isoformat(), hash_secret(phone_secret), request.device_label,
         DEFAULT_TRANSPORT, row["id"]),
    )
    db.commit()
    if claimed.rowcount != 1:
        raise _error(410, "pairing_expired", EXPIRED_MESSAGE)
    return PairResult(session_id=row["id"], phone_secret=phone_secret)


def end_session(db: sqlite3.Connection, now: datetime, session_id: str) -> bool:
    """Mark the session ended. Returns False when it does not exist. Repeating it is harmless."""
    row = get_session_row(db, session_id)
    if row is None:
        return False
    db.execute(
        "UPDATE capture_sessions SET status = 'ended', ended_at = COALESCE(ended_at, ?) WHERE id = ?",
        (now.isoformat(), session_id),
    )
    db.commit()
    return True


def phone_secret_is_valid(db: sqlite3.Connection, session_id: str, phone_secret: str | None) -> bool:
    """True only for a paired (not ended) session whose phone secret matches."""
    if not phone_secret:
        return False
    row = get_session_row(db, session_id)
    if row is None or row["status"] != "paired" or not row["phone_secret_hash"]:
        return False
    return hmac.compare_digest(row["phone_secret_hash"], hash_secret(phone_secret))


def store_telemetry(db: sqlite3.Connection, now: datetime, session_id: str, point: TelemetryIn) -> None:
    db.execute(
        "INSERT INTO telemetry_points (id, capture_session_id, captured_at, received_at, latitude, "
        "longitude, accuracy_m, heading_deg) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (str(uuid.uuid4()), session_id, point.captured_at, now.isoformat(), point.latitude,
         point.longitude, point.accuracy_m, point.heading_deg),
    )
    db.commit()


def _last_telemetry(db: sqlite3.Connection, session_id: str) -> TelemetryPoint | None:
    row = db.execute(
        "SELECT * FROM telemetry_points WHERE capture_session_id = ? "
        "ORDER BY received_at DESC, rowid DESC LIMIT 1",
        (session_id,),
    ).fetchone()
    if row is None:
        return None
    return TelemetryPoint(
        captured_at=row["captured_at"],
        received_at=row["received_at"],
        latitude=row["latitude"],
        longitude=row["longitude"],
        accuracy_m=row["accuracy_m"],
        heading_deg=row["heading_deg"],
    )


def session_status(db: sqlite3.Connection, session_id: str) -> CaptureSessionStatus | None:
    row = get_session_row(db, session_id)
    if row is None:
        return None
    return CaptureSessionStatus(
        session_id=row["id"],
        status=row["status"],
        transport=row["transport"],
        device_label=row["device_label"],
        created_at=row["created_at"],
        started_at=row["started_at"],
        ended_at=row["ended_at"],
        last_telemetry=_last_telemetry(db, session_id),
    )
