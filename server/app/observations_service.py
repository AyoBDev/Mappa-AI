"""Save an analysed frame as an evidence-backed observation (Block F). No HTTP in here.

Order matters: everything is checked first, so a refused request writes nothing. The frame is
blurred where a person was detected BEFORE it is hashed and written (CORE section 2, rule 9).
"""

from __future__ import annotations

import hashlib
import io
import json
import os
import sqlite3
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path

from PIL import Image, UnidentifiedImageError

from app.config import EVIDENCE_JPEG_QUALITY, EVIDENCE_MEDIA_TYPE, GPS_MATCH_WINDOW_SECONDS
from app.privacy import PERSON_CLASS_KEY, blur_regions
from app.schemas import BBox, CreatedObservation

WHOLE_FRAME_CLASS_KEY = "whole_frame"
WHOLE_FRAME_LABEL = "Whole frame"
LIVE_SOURCE = "live_phone"
PRERECORDED_SOURCE = "prerecorded_clip"
PRERECORDED_TRANSPORT = "prerecorded"
MAX_LATITUDE, MAX_LONGITUDE = 90.0, 180.0


class CaptureRefused(Exception):
    """The request cannot be saved. `code` and `message` go back to the operator."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass(frozen=True)
class CaptureRequest:
    frame: bytes
    inference_id: str
    capture_session_id: str
    observed_at: str
    detection_id: str | None = None
    note: str | None = None
    manual_lat: float | None = None
    manual_lon: float | None = None


@dataclass(frozen=True)
class Location:
    source: str  # gps | manual | none
    latitude: float | None = None
    longitude: float | None = None
    accuracy_m: float | None = None


NO_LOCATION = Location(source="none")


@dataclass(frozen=True)
class EvidenceFile:
    data: bytes
    width: int
    height: int


def _decode_frame(data: bytes) -> Image.Image:
    try:
        image = Image.open(io.BytesIO(data))
        image.load()
        return image.convert("RGB")
    except (UnidentifiedImageError, OSError):
        raise CaptureRefused("invalid_image", "The frame could not be read as an image.") from None


def _check_manual_coordinates(latitude: float | None, longitude: float | None) -> None:
    if latitude is None or longitude is None:
        return
    if abs(latitude) > MAX_LATITUDE or abs(longitude) > MAX_LONGITUDE:
        raise CaptureRefused("invalid_location", "The manual location is not a place on Earth.")


def _load_session(db: sqlite3.Connection, session_id: str) -> sqlite3.Row:
    row = db.execute("SELECT * FROM capture_sessions WHERE id = ?", (session_id,)).fetchone()
    if row is None:
        raise CaptureRefused("unknown_session", "That capture session does not exist.")
    return row


def _check_inference(db: sqlite3.Connection, request: CaptureRequest) -> None:
    inference = db.execute(
        "SELECT capture_session_id FROM vision_inferences WHERE id = ?", (request.inference_id,)
    ).fetchone()
    if inference is None or inference["capture_session_id"] != request.capture_session_id:
        raise CaptureRefused("invalid_inference", "That analysed frame does not belong to this capture session.")


def _chosen_detection(db: sqlite3.Connection, request: CaptureRequest) -> sqlite3.Row | None:
    if request.detection_id is None:
        return None
    detection = db.execute(
        "SELECT * FROM detections WHERE id = ? AND inference_id = ?", (request.detection_id, request.inference_id)
    ).fetchone()
    if detection is None:
        raise CaptureRefused("invalid_detection", "That detection does not belong to this analysed frame.")
    return detection


def _person_boxes(db: sqlite3.Connection, inference_id: str) -> list[BBox]:
    rows = db.execute(
        "SELECT bbox FROM detections WHERE inference_id = ? AND class_key = ?", (inference_id, PERSON_CLASS_KEY)
    ).fetchall()
    return [BBox.model_validate(json.loads(row["bbox"])) for row in rows]


def prepare_evidence(frame: bytes, person_boxes: list[BBox]) -> EvidenceFile:
    """The bytes that will be saved: the frame as sent, or a blurred re-encode when people are in it."""
    image = _decode_frame(frame)
    if not person_boxes:
        return EvidenceFile(data=frame, width=image.width, height=image.height)
    buffer = io.BytesIO()
    blur_regions(image, person_boxes).save(buffer, format="JPEG", quality=EVIDENCE_JPEG_QUALITY)
    return EvidenceFile(data=buffer.getvalue(), width=image.width, height=image.height)


def choose_location(
    db: sqlite3.Connection, request: CaptureRequest, now: datetime
) -> Location:
    """GPS nearest to now within the window; else a complete manual pair; else none. Never interpolated."""
    window = timedelta(seconds=GPS_MATCH_WINDOW_SECONDS)
    candidates = db.execute(
        "SELECT * FROM telemetry_points WHERE capture_session_id = ? AND received_at >= ? AND received_at <= ?",
        (request.capture_session_id, (now - window).isoformat(), (now + window).isoformat()),
    ).fetchall()
    if candidates:
        nearest = min(candidates, key=lambda row: abs(datetime.fromisoformat(row["received_at"]) - now))
        return Location("gps", nearest["latitude"], nearest["longitude"], nearest["accuracy_m"])
    if request.manual_lat is not None and request.manual_lon is not None:
        return Location("manual", request.manual_lat, request.manual_lon)
    return NO_LOCATION


def _write_evidence_file(evidence_dir: Path, name: str, data: bytes) -> None:
    path = evidence_dir / name
    if path.exists():
        return
    evidence_dir.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_bytes(data)
    os.replace(temporary, path)


def _store_evidence_asset(
    db: sqlite3.Connection, evidence_dir: Path, evidence: EvidenceFile, captured_at: str, now: datetime
) -> str:
    """Save the file under its hash and return the asset id. The same image reuses the asset."""
    sha256 = hashlib.sha256(evidence.data).hexdigest()
    existing = db.execute("SELECT id FROM evidence_assets WHERE sha256 = ?", (sha256,)).fetchone()
    storage_path = f"{sha256}.jpg"
    _write_evidence_file(evidence_dir, storage_path, evidence.data)
    if existing is not None:
        return existing["id"]
    asset_id = str(uuid.uuid4())
    db.execute(
        "INSERT INTO evidence_assets (id, storage_path, media_type, sha256, width, height, captured_at, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (asset_id, storage_path, EVIDENCE_MEDIA_TYPE, sha256, evidence.width, evidence.height, captured_at, now.isoformat()),
    )
    return asset_id


def _source_type(session: sqlite3.Row) -> str:
    return PRERECORDED_SOURCE if session["transport"] == PRERECORDED_TRANSPORT else LIVE_SOURCE


def create_observation(
    db: sqlite3.Connection, evidence_dir: Path, request: CaptureRequest, now: datetime
) -> CreatedObservation:
    _check_manual_coordinates(request.manual_lat, request.manual_lon)
    session = _load_session(db, request.capture_session_id)
    _check_inference(db, request)
    detection = _chosen_detection(db, request)
    evidence = prepare_evidence(request.frame, _person_boxes(db, request.inference_id))
    location = choose_location(db, request, now)

    class_key = detection["class_key"] if detection else WHOLE_FRAME_CLASS_KEY
    label = detection["label"] if detection else WHOLE_FRAME_LABEL
    asset_id = _store_evidence_asset(db, evidence_dir, evidence, request.observed_at, now)
    observation_id = str(uuid.uuid4())
    db.execute(
        "INSERT INTO observations (id, source_type, capture_session_id, inference_id, detection_id, "
        "evidence_asset_id, observed_at, latitude, longitude, location_accuracy_m, location_source, "
        "class_key, label, original_class_key, operator_note, review_state, is_synthetic, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'needs_review', 0, ?)",
        (
            observation_id, _source_type(session), request.capture_session_id, request.inference_id,
            request.detection_id, asset_id, request.observed_at, location.latitude, location.longitude,
            location.accuracy_m, location.source, class_key, label, class_key, request.note, now.isoformat(),
        ),
    )
    db.commit()
    return CreatedObservation(id=observation_id, review_state="needs_review")
