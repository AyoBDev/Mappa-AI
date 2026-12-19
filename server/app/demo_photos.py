"""Synthetic demo records built from photos in public/demo/photos (founder decision, 19 Dec 2026).

Each record pairs a photo with the real model's output on it, stored once by
`scripts/analyse_demo_photos.py` in `<photos>/analysis.json`. The detection and its box are
real model output; the location is made up, so every record is marked synthetic and says so.

A photo is used only when it is unchanged since it was analysed and the model found the
chosen class on it. Otherwise it is skipped: stale boxes would blur the wrong places.
People and number-plate areas are blurred before the evidence is written and hashed.
"""

from __future__ import annotations

import hashlib
import io
import json
import sqlite3
import uuid
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

from PIL import Image

from app.privacy import PERSON_CLASS_KEY, blur_regions
from app.schemas import BBox
from app.synthetic import (
    GENERIC_LATITUDE,
    GENERIC_LONGITUDE,
    SEED_LOCATION_SOURCE,
    SEED_REVIEWER,
    SYNTHETIC_REVIEW_NOTE,
    SYNTHETIC_SOURCE_TYPE,
)
from app.vision.service import resize_for_inference

MANIFEST_FILE = Path(__file__).resolve().parent / "domain" / "demo_photos.json"
ANALYSIS_FILE_NAME = "analysis.json"
DEMO_SESSION_ID = "demo-photos"
DEMO_SESSION_LABEL = "Demo photos (web images)"
EVIDENCE_JPEG_QUALITY = 88
PHOTO_NOTE = (
    "DEMO / SYNTHETIC record: a web photo, not taken by Mappa. The box is the model's real output "
    "on this photo; the location is synthetic, not where the photo was taken."
)
VEHICLE_CLASS_KEYS = frozenset({"vehicle_car", "vehicle_truck", "vehicle_bus", "vehicle_motorcycle", "vehicle_tricycle"})
# Number plates sit low on a vehicle, front or back, so the lower part of every vehicle box is blurred.
PLATE_BAND_TOP_FRACTION = 0.55


@dataclass(frozen=True)
class DemoPhoto:
    id: str
    file: str
    pack_id: str
    class_key: str
    review_state: str
    latitude_offset: float
    longitude_offset: float
    # (left, top, right, bottom) fractions of the frame for people or plates the model missed,
    # found by looking at the stored evidence. Safe because a changed photo is never used.
    extra_privacy_blur: tuple[tuple[float, float, float, float], ...] = ()


def load_manifest() -> list[DemoPhoto]:
    """The committed list of which photo becomes which record (the photos themselves stay out of git)."""
    entries = json.loads(MANIFEST_FILE.read_text())["photos"]
    return [
        DemoPhoto(
            id=entry["id"],
            file=entry["file"],
            pack_id=entry["packId"],
            class_key=entry["classKey"],
            review_state=entry["reviewState"],
            latitude_offset=entry["latitudeOffset"],
            longitude_offset=entry["longitudeOffset"],
            extra_privacy_blur=tuple(tuple(region) for region in entry.get("extraPrivacyBlur", [])),
        )
        for entry in entries
    ]


def photo_sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_analysis(photos_dir: Path) -> dict[str, dict]:
    path = photos_dir / ANALYSIS_FILE_NAME
    if not path.is_file():
        return {}
    return json.loads(path.read_text()).get("records", {})


def choose_detection(detections: list[dict], class_key: str) -> dict | None:
    """The model's best-scoring detection of the chosen class, if it found one."""
    matches = [detection for detection in detections if detection["classKey"] == class_key]
    return max(matches, key=lambda detection: detection["score"]) if matches else None


def plate_band(box: BBox) -> BBox:
    top = box.y + box.height * PLATE_BAND_TOP_FRACTION
    return BBox(x=box.x, y=top, width=box.width, height=box.y + box.height - top)


def privacy_boxes(detections: list[dict], extra_regions: tuple[tuple[float, float, float, float], ...] = ()) -> list[BBox]:
    """Whole person boxes, the plate band of every vehicle box, and any regions listed by hand."""
    boxes = [BBox(x=left, y=top, width=right - left, height=bottom - top) for left, top, right, bottom in extra_regions]
    for detection in detections:
        box = BBox(**detection["bbox"])
        if detection["classKey"] == PERSON_CLASS_KEY:
            boxes.append(box)
        elif detection["classKey"] in VEHICLE_CLASS_KEYS:
            boxes.append(plate_band(box))
    return boxes


def usable_analysis(photos_dir: Path, record: DemoPhoto, analysis: dict[str, dict]) -> dict | None:
    """The stored analysis for this record, only if it still matches the photo and found the class."""
    photo = photos_dir / record.file
    entry = analysis.get(record.id)
    if entry is None or not photo.is_file():
        return None
    if entry["file"] != record.file or entry["photoSha256"] != photo_sha256(photo):
        return None
    if choose_detection(entry["detections"], record.class_key) is None:
        return None
    return entry


def render_evidence(photo: Path, entry: dict, extra_regions: tuple[tuple[float, float, float, float], ...] = ()) -> tuple[bytes, tuple[int, int]]:
    """The frame the model analysed, with people and plates blurred, as JPEG bytes and its size."""
    with Image.open(photo) as opened:
        frame = resize_for_inference(opened.convert("RGB"), entry["frameMaxSidePx"])
    buffer = io.BytesIO()
    blur_regions(frame, privacy_boxes(entry["detections"], extra_regions)).save(buffer, format="JPEG", quality=EVIDENCE_JPEG_QUALITY)
    return buffer.getvalue(), frame.size


def seed_photo_records(
    connection: sqlite3.Connection,
    evidence_dir: Path,
    now: datetime,
    photos_dir: Path | None,
    manifest: list[DemoPhoto],
) -> int:
    """Insert the photo records that can be built and are not already present. Returns how many exist."""
    if photos_dir is None or not photos_dir.is_dir():
        return 0
    analysis = load_analysis(photos_dir)
    present = 0
    for record in manifest:
        if connection.execute("SELECT 1 FROM observations WHERE id = ?", (record.id,)).fetchone():
            present += 1
            continue
        entry = usable_analysis(photos_dir, record, analysis)
        if entry is None:
            continue
        evidence_dir.mkdir(parents=True, exist_ok=True)
        _insert_photo_record(connection, evidence_dir, now.isoformat(), photos_dir / record.file, record, entry)
        present += 1
    connection.commit()
    return present


def _insert_demo_session(connection: sqlite3.Connection, stamp: str) -> None:
    connection.execute(
        "INSERT OR IGNORE INTO capture_sessions (id, device_label, status, created_at, started_at, ended_at, is_demo) "
        "VALUES (?, ?, 'ended', ?, ?, ?, 1)",
        (DEMO_SESSION_ID, DEMO_SESSION_LABEL, stamp, stamp, stamp),
    )


def _insert_inference(connection: sqlite3.Connection, stamp: str, entry: dict) -> tuple[str, dict[int, str]]:
    """Store the analysis as an inference with its detections. Returns its id and detection ids by position."""
    inference_id = str(uuid.uuid4())
    model = entry["model"]
    connection.execute(
        "INSERT INTO vision_inferences (id, capture_session_id, frame_timestamp, model_provider, model_name, "
        "model_version, compute_device, prompt_set_id, prompt_set_version, inference_ms, status, raw_response, "
        "created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?)",
        (
            inference_id, DEMO_SESSION_ID, entry["analysedAt"], model["provider"], model["name"], model["version"],
            entry["computeDevice"], entry["packId"], entry["packVersion"], entry["inferenceMs"],
            json.dumps({"source": "scripts/analyse_demo_photos.py"}), stamp,
        ),
    )
    detection_ids: dict[int, str] = {}
    for position, detection in enumerate(entry["detections"]):
        detection_ids[position] = str(uuid.uuid4())
        connection.execute(
            "INSERT INTO detections (id, inference_id, label, class_key, score, bbox, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                detection_ids[position], inference_id, detection["label"], detection["classKey"],
                detection["score"], json.dumps(detection["bbox"]), stamp,
            ),
        )
    return inference_id, detection_ids


def _insert_photo_record(
    connection: sqlite3.Connection, evidence_dir: Path, stamp: str, photo: Path, record: DemoPhoto, entry: dict
) -> None:
    _insert_demo_session(connection, stamp)
    inference_id, detection_ids = _insert_inference(connection, stamp, entry)
    chosen = choose_detection(entry["detections"], record.class_key)
    chosen_id = detection_ids[entry["detections"].index(chosen)]

    jpeg, (width, height) = render_evidence(photo, entry, record.extra_privacy_blur)
    storage_path = f"{record.id}.jpg"
    (evidence_dir / storage_path).write_bytes(jpeg)
    evidence_id = f"E-{record.id}"
    connection.execute(
        "INSERT INTO evidence_assets (id, storage_path, media_type, sha256, width, height, captured_at, created_at) "
        "VALUES (?, ?, 'image/jpeg', ?, ?, ?, ?, ?)",
        (evidence_id, storage_path, hashlib.sha256(jpeg).hexdigest(), width, height, stamp, stamp),
    )
    connection.execute(
        "INSERT INTO observations (id, source_type, capture_session_id, inference_id, detection_id, "
        "evidence_asset_id, observed_at, latitude, longitude, location_source, class_key, label, "
        "original_class_key, operator_note, review_state, is_synthetic, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)",
        (
            record.id, SYNTHETIC_SOURCE_TYPE, DEMO_SESSION_ID, inference_id, chosen_id, evidence_id, stamp,
            GENERIC_LATITUDE + record.latitude_offset, GENERIC_LONGITUDE + record.longitude_offset,
            SEED_LOCATION_SOURCE, chosen["classKey"], chosen["label"], chosen["classKey"], PHOTO_NOTE,
            record.review_state, stamp,
        ),
    )
    if record.review_state == "confirmed":
        connection.execute(
            "INSERT INTO review_actions (id, observation_id, action, previous_state, new_state, previous_class_key, "
            "new_class_key, note, reviewer, created_at) VALUES (?, ?, 'confirm', 'needs_review', 'confirmed', ?, ?, ?, ?, ?)",
            (str(uuid.uuid4()), record.id, chosen["classKey"], chosen["classKey"], SYNTHETIC_REVIEW_NOTE, SEED_REVIEWER, stamp),
        )
