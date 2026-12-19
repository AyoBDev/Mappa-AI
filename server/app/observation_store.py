"""Reading observations from SQLite. No HTTP in here."""

from __future__ import annotations

import json
import sqlite3

from app.schemas import ObservationDetail, ObservationSummary, ReviewAction


class ObservationNotFound(Exception):
    pass


def evidence_url(evidence_asset_id: str | None) -> str | None:
    return f"/api/evidence/{evidence_asset_id}" if evidence_asset_id else None


def to_summary(row: sqlite3.Row) -> ObservationSummary:
    return ObservationSummary(
        id=row["id"],
        source_type=row["source_type"],
        capture_session_id=row["capture_session_id"],
        observed_at=row["observed_at"],
        latitude=row["latitude"],
        longitude=row["longitude"],
        location_accuracy_m=row["location_accuracy_m"],
        location_source=row["location_source"],
        class_key=row["class_key"],
        label=row["label"],
        original_class_key=row["original_class_key"],
        operator_note=row["operator_note"],
        review_state=row["review_state"],
        is_synthetic=bool(row["is_synthetic"]),
        evidence_url=evidence_url(row["evidence_asset_id"]),
    )


def list_observations(
    db: sqlite3.Connection,
    *,
    session_id: str | None,
    status: str | None,
    include_synthetic: bool,
    limit: int,
    offset: int,
) -> list[ObservationSummary]:
    clauses, params = [], []
    if session_id:
        clauses.append("capture_session_id = ?")
        params.append(session_id)
    if status:
        clauses.append("review_state = ?")
        params.append(status)
    if not include_synthetic:
        clauses.append("is_synthetic = 0")
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    rows = db.execute(
        f"SELECT * FROM observations {where} ORDER BY observed_at DESC, created_at DESC, id DESC "
        "LIMIT ? OFFSET ?",
        (*params, limit, offset),
    ).fetchall()
    return [to_summary(row) for row in rows]


def get_row(db: sqlite3.Connection, observation_id: str) -> sqlite3.Row:
    row = db.execute("SELECT * FROM observations WHERE id = ?", (observation_id,)).fetchone()
    if row is None:
        raise ObservationNotFound(observation_id)
    return row


def _inference_dict(row: sqlite3.Row | None) -> dict | None:
    if row is None:
        return None
    return {
        "inferenceId": row["id"],
        "captureSessionId": row["capture_session_id"],
        "frameTimestamp": row["frame_timestamp"],
        "modelProvider": row["model_provider"],
        "modelName": row["model_name"],
        "modelVersion": row["model_version"],
        "computeDevice": row["compute_device"],
        "promptSetId": row["prompt_set_id"],
        "promptSetVersion": row["prompt_set_version"],
        "inferenceMs": row["inference_ms"],
        "status": row["status"],
    }


def _detection_dict(row: sqlite3.Row | None) -> dict | None:
    if row is None:
        return None
    return {
        "detectionId": row["id"],
        "label": row["label"],
        "classKey": row["class_key"],
        "score": row["score"],
        "bbox": json.loads(row["bbox"]),
    }


def review_history(db: sqlite3.Connection, observation_id: str) -> list[ReviewAction]:
    rows = db.execute(
        "SELECT * FROM review_actions WHERE observation_id = ? ORDER BY created_at, rowid",
        (observation_id,),
    ).fetchall()
    return [
        ReviewAction(
            id=r["id"],
            observation_id=r["observation_id"],
            action=r["action"],
            previous_state=r["previous_state"],
            new_state=r["new_state"],
            previous_class_key=r["previous_class_key"],
            new_class_key=r["new_class_key"],
            note=r["note"],
            reviewer=r["reviewer"],
            created_at=r["created_at"],
        )
        for r in rows
    ]


def get_detail(db: sqlite3.Connection, observation_id: str) -> ObservationDetail:
    row = get_row(db, observation_id)
    inference = db.execute(
        "SELECT * FROM vision_inferences WHERE id = ?", (row["inference_id"],)
    ).fetchone()
    detection = db.execute("SELECT * FROM detections WHERE id = ?", (row["detection_id"],)).fetchone()
    return ObservationDetail(
        **to_summary(row).model_dump(),
        inference=_inference_dict(inference),
        detection=_detection_dict(detection),
        review_history=review_history(db, observation_id),
    )
