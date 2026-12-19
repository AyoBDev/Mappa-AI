import sqlite3
from pathlib import Path

from app.db import create_schema, get_connection

EXPECTED_TABLES = {
    "capture_sessions",
    "telemetry_points",
    "vision_inferences",
    "detections",
    "evidence_assets",
    "observations",
    "review_actions",
}


def table_names(connection: sqlite3.Connection) -> set[str]:
    rows = connection.execute(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
    ).fetchall()
    return {row["name"] for row in rows}


def test_create_schema_creates_all_seven_tables(tmp_path: Path) -> None:
    connection = get_connection(tmp_path / "mappa.db")
    create_schema(connection)
    assert table_names(connection) == EXPECTED_TABLES


def test_create_schema_twice_is_safe(tmp_path: Path) -> None:
    connection = get_connection(tmp_path / "mappa.db")
    create_schema(connection)
    connection.execute(
        "INSERT INTO evidence_assets (id, storage_path, sha256) VALUES ('e1', 'p', 'h')"
    )
    connection.commit()
    create_schema(connection)
    assert table_names(connection) == EXPECTED_TABLES
    assert connection.execute("SELECT COUNT(*) AS n FROM evidence_assets").fetchone()["n"] == 1


def test_connection_returns_named_rows_in_wal_mode(tmp_path: Path) -> None:
    connection = get_connection(tmp_path / "mappa.db")
    mode = connection.execute("PRAGMA journal_mode").fetchone()[0]
    assert mode == "wal"
    assert connection.execute("SELECT 1 AS one").fetchone()["one"] == 1
