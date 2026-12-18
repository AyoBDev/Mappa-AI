"""SQLite access: connection factory and schema (CORE section 6)."""

from __future__ import annotations

import sqlite3
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS capture_sessions (
    id TEXT PRIMARY KEY,
    pairing_token_hash TEXT,
    pairing_code_hash TEXT,
    pairing_expires_at TEXT,
    pairing_used_at TEXT,
    failed_pair_attempts INTEGER DEFAULT 0,
    phone_secret_hash TEXT,
    device_label TEXT,
    status TEXT NOT NULL,
    transport TEXT,
    created_at TEXT,
    started_at TEXT,
    ended_at TEXT,
    is_demo INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS telemetry_points (
    id TEXT PRIMARY KEY,
    capture_session_id TEXT NOT NULL,
    captured_at TEXT,
    received_at TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    accuracy_m REAL,
    heading_deg REAL
);

CREATE TABLE IF NOT EXISTS vision_inferences (
    id TEXT PRIMARY KEY,
    capture_session_id TEXT,
    frame_timestamp TEXT NOT NULL,
    model_provider TEXT,
    model_name TEXT,
    model_version TEXT,
    compute_device TEXT,
    prompt_set_id TEXT,
    prompt_set_version TEXT,
    inference_ms INTEGER,
    status TEXT,
    raw_response TEXT,
    created_at TEXT
);

CREATE TABLE IF NOT EXISTS detections (
    id TEXT PRIMARY KEY,
    inference_id TEXT NOT NULL,
    label TEXT,
    class_key TEXT,
    score REAL,
    bbox TEXT,
    created_at TEXT
);

CREATE TABLE IF NOT EXISTS evidence_assets (
    id TEXT PRIMARY KEY,
    storage_path TEXT NOT NULL,
    media_type TEXT,
    sha256 TEXT NOT NULL,
    width INTEGER,
    height INTEGER,
    captured_at TEXT,
    created_at TEXT
);

CREATE TABLE IF NOT EXISTS observations (
    id TEXT PRIMARY KEY,
    source_type TEXT NOT NULL,
    capture_session_id TEXT,
    inference_id TEXT,
    detection_id TEXT,
    evidence_asset_id TEXT,
    observed_at TEXT NOT NULL,
    latitude REAL,
    longitude REAL,
    location_accuracy_m REAL,
    location_source TEXT NOT NULL,
    class_key TEXT,
    label TEXT,
    original_class_key TEXT,
    operator_note TEXT,
    review_state TEXT NOT NULL,
    is_synthetic INTEGER DEFAULT 0,
    created_at TEXT
);

CREATE TABLE IF NOT EXISTS review_actions (
    id TEXT PRIMARY KEY,
    observation_id TEXT NOT NULL,
    action TEXT NOT NULL,
    previous_state TEXT,
    new_state TEXT,
    previous_class_key TEXT,
    new_class_key TEXT,
    note TEXT,
    reviewer TEXT DEFAULT 'demo-reviewer',
    created_at TEXT
);
"""


def get_connection(path: Path | str) -> sqlite3.Connection:
    """Open a connection with named-column rows and WAL journaling.

    The connection may be used from FastAPI worker threads, so thread checking is off.
    Callers serialise writes through short transactions.
    """
    connection = sqlite3.connect(str(path), check_same_thread=False, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA journal_mode = WAL")
    return connection


def create_schema(connection: sqlite3.Connection) -> None:
    connection.executescript(SCHEMA)
    connection.commit()
