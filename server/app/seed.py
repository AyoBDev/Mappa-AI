"""Synthetic demo observations.

When the photos folder holds analysed demo photos, the records are built from them
(`app.demo_photos`). Otherwise the five placeholder records D-001..D-005 are used.
Everything created here is marked is_synthetic=1 and source_type=synthetic_demo.
The coordinates are a generic point near central Ilorin, not a real location of any
asset. Placeholder evidence images are flat navy cards, never real-looking photos.
"""

from __future__ import annotations

import hashlib
import io
import sqlite3
import uuid
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

from PIL import Image, ImageDraw

from app import demo_photos
from app.synthetic import (
    GENERIC_LATITUDE,
    GENERIC_LONGITUDE,
    SEED_LOCATION_SOURCE,
    SEED_REVIEWER,
    SYNTHETIC_REVIEW_NOTE,
    SYNTHETIC_SOURCE_TYPE,
)

SYNTHETIC_NOTE = "DEMO / SYNTHETIC record. Coordinates are synthetic, not a real asset location."
PLACEHOLDER_TEXT = "DEMO / SYNTHETIC"
PLACEHOLDER_SIZE = (640, 360)
PLACEHOLDER_BACKGROUND = (11, 31, 58)
PLACEHOLDER_FOREGROUND = (255, 255, 255)
PLACEHOLDER_TEXT_POSITION = (24, 24)
PLACEHOLDER_JPEG_QUALITY = 85


@dataclass(frozen=True)
class SeedRecord:
    id: str
    class_key: str
    label: str
    review_state: str
    latitude_offset: float
    longitude_offset: float


SEED_RECORDS = [
    SeedRecord("D-001", "road_surface_damage_candidate", "possible pothole", "needs_review", 0.0008, 0.0006),
    SeedRecord("D-002", "streetlight_candidate", "streetlight candidate", "needs_review", -0.0005, 0.0011),
    SeedRecord("D-003", "road_excavation_candidate", "possible road excavation", "confirmed", 0.0013, -0.0009),
    SeedRecord("D-004", "utility_cabinet_candidate", "utility cabinet candidate", "needs_review", -0.0012, -0.0004),
    SeedRecord("D-005", "standing_water_candidate", "possible standing water", "needs_review", 0.0003, -0.0015),
]


def render_placeholder_jpeg(record_id: str) -> bytes:
    image = Image.new("RGB", PLACEHOLDER_SIZE, PLACEHOLDER_BACKGROUND)
    draw = ImageDraw.Draw(image)
    draw.text(PLACEHOLDER_TEXT_POSITION, f"{PLACEHOLDER_TEXT}  {record_id}", fill=PLACEHOLDER_FOREGROUND)
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=PLACEHOLDER_JPEG_QUALITY)
    return buffer.getvalue()


def seed_demo_data(connection: sqlite3.Connection, evidence_dir: Path, now: datetime, photos_dir: Path | None = None) -> None:
    """Insert the synthetic records that are not already present.

    Photo records from `photos_dir` replace the placeholders; the placeholders are used only
    when not one photo record can be built.
    """
    evidence_dir.mkdir(parents=True, exist_ok=True)
    if demo_photos.seed_photo_records(connection, evidence_dir, now, photos_dir, demo_photos.load_manifest()):
        return
    timestamp = now.isoformat()
    for record in SEED_RECORDS:
        exists = connection.execute("SELECT 1 FROM observations WHERE id = ?", (record.id,)).fetchone()
        if exists:
            continue
        _insert_record(connection, evidence_dir, record, timestamp)
    connection.commit()


def _insert_record(
    connection: sqlite3.Connection, evidence_dir: Path, record: SeedRecord, timestamp: str
) -> None:
    jpeg, size = render_placeholder_jpeg(record.id), PLACEHOLDER_SIZE
    storage_path = f"{record.id}.jpg"
    (evidence_dir / storage_path).write_bytes(jpeg)
    evidence_id = f"E-{record.id}"
    connection.execute(
        "INSERT INTO evidence_assets (id, storage_path, media_type, sha256, width, height, "
        "captured_at, created_at) VALUES (?, ?, 'image/jpeg', ?, ?, ?, ?, ?)",
        (
            evidence_id,
            storage_path,
            hashlib.sha256(jpeg).hexdigest(),
            size[0],
            size[1],
            timestamp,
            timestamp,
        ),
    )
    connection.execute(
        "INSERT INTO observations (id, source_type, evidence_asset_id, observed_at, latitude, "
        "longitude, location_source, class_key, label, original_class_key, operator_note, "
        "review_state, is_synthetic, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)",
        (
            record.id,
            SYNTHETIC_SOURCE_TYPE,
            evidence_id,
            timestamp,
            GENERIC_LATITUDE + record.latitude_offset,
            GENERIC_LONGITUDE + record.longitude_offset,
            SEED_LOCATION_SOURCE,
            record.class_key,
            record.label,
            record.class_key,
            SYNTHETIC_NOTE,
            record.review_state,
            timestamp,
        ),
    )
    if record.review_state == "confirmed":
        connection.execute(
            "INSERT INTO review_actions (id, observation_id, action, previous_state, new_state, "
            "previous_class_key, new_class_key, note, reviewer, created_at) "
            "VALUES (?, ?, 'confirm', 'needs_review', 'confirmed', ?, ?, ?, ?, ?)",
            (
                str(uuid.uuid4()),
                record.id,
                record.class_key,
                record.class_key,
                SYNTHETIC_REVIEW_NOTE,
                SEED_REVIEWER,
                timestamp,
            ),
        )
