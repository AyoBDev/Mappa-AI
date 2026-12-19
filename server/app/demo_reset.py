"""Demo reset: remove synthetic/demo data, end sessions, re-seed (Block B demo reset rules)."""

from __future__ import annotations

import sqlite3
from datetime import datetime
from pathlib import Path

from app.evidence_files import delete_evidence_file
from app.seed import seed_demo_data

CONFIRMATION_PHRASE = "RESET DEMO"


def _in_clause(values: list[str]) -> str:
    return ",".join("?" for _ in values)


def _delete_observations(db: sqlite3.Connection, evidence_dir: Path, where: str) -> None:
    """Delete observations matching `where`, with their review rows, evidence rows and files."""
    rows = db.execute(
        f"SELECT o.id AS id, e.id AS evidence_id, e.storage_path AS path "
        f"FROM observations o LEFT JOIN evidence_assets e ON e.id = o.evidence_asset_id WHERE {where}"
    ).fetchall()
    if not rows:
        return
    observation_ids = [row["id"] for row in rows]
    evidence = [(row["evidence_id"], row["path"]) for row in rows if row["evidence_id"]]
    db.execute(f"DELETE FROM review_actions WHERE observation_id IN ({_in_clause(observation_ids)})", observation_ids)
    db.execute(f"DELETE FROM observations WHERE id IN ({_in_clause(observation_ids)})", observation_ids)
    if evidence:
        db.execute(f"DELETE FROM evidence_assets WHERE id IN ({_in_clause([e[0] for e in evidence])})", [e[0] for e in evidence])
        for _, storage_path in evidence:
            delete_evidence_file(evidence_dir, storage_path)


def _delete_session_data(db: sqlite3.Connection, session_where: str) -> None:
    """Delete sessions matching `session_where` with their telemetry, inferences and detections."""
    ids = [row["id"] for row in db.execute(f"SELECT id FROM capture_sessions WHERE {session_where}")]
    if not ids:
        return
    marks = _in_clause(ids)
    db.execute(
        f"DELETE FROM detections WHERE inference_id IN "
        f"(SELECT id FROM vision_inferences WHERE capture_session_id IN ({marks}))",
        ids,
    )
    db.execute(f"DELETE FROM vision_inferences WHERE capture_session_id IN ({marks})", ids)
    db.execute(f"DELETE FROM telemetry_points WHERE capture_session_id IN ({marks})", ids)
    db.execute(f"DELETE FROM capture_sessions WHERE id IN ({marks})", ids)


def reset_demo(
    db: sqlite3.Connection,
    evidence_dir: Path,
    now: datetime,
    *,
    include_live_captures: bool,
    photos_dir: Path | None = None,
) -> None:
    stamp = now.isoformat()
    with db:
        _delete_observations(db, evidence_dir, "o.is_synthetic = 1")
        if include_live_captures:
            _delete_observations(db, evidence_dir, "o.is_synthetic = 0")
            _delete_session_data(db, "1 = 1")
        else:
            _delete_session_data(db, "is_demo = 1")
            db.execute(
                "UPDATE capture_sessions SET status = 'ended', ended_at = COALESCE(ended_at, ?) "
                "WHERE status != 'ended'",
                (stamp,),
            )
    seed_demo_data(db, evidence_dir, now, photos_dir)
