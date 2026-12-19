"""Block H5: export one capture session as static files for the hosted showcase.

Run from server/ AFTER the rehearsal, on the real session only:
    uv run python -m scripts.export_showcase --session <session id> [--precise-gps]

It writes public/showcase/session.json and copies the session's evidence JPEGs to public/showcase/evidence/.
Then it prints every evidence file and operator note, so you can check them for faces, number plates and
personal details before anything is published. `public/showcase/` is not committed until you have done that.

What is exported: only the observations of the given session, the inferences and detections they link to,
their evidence images and their review history. Seed records are never exported (their photos may be web
images you do not own). The session record carries no device label and no last exact position.
Coordinates are rounded to 3 decimals (about 100 m) unless --precise-gps; the JSON records which.
"""

from __future__ import annotations

import argparse
import json
import shutil
import sqlite3
import sys
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from app.config import REPO_ROOT, Settings
from app.db import get_connection
from app.domain.views import load_packs
from app.evidence_files import safe_evidence_path
from app.observation_store import get_detail
from app.schemas import (
    CaptureSessionStatus,
    Detection,
    InferenceResult,
    ModelInfo,
    ObservationDetail,
    TelemetryPoint,
)

COORDINATE_DECIMALS = 3  # about 100 m
DEFAULT_OUTPUT_DIR = REPO_ROOT / "public" / "showcase"
SESSION_FILE_NAME = "session.json"
EVIDENCE_FOLDER_NAME = "evidence"
TIMESTAMP_FORMAT = "%Y-%m-%dT%H:%M:%SZ"
DATE_LENGTH = len("2026-12-19")
UNKNOWN_VALUE = "unknown"


class ExportError(Exception):
    """The export cannot be made safely. The message says what to fix."""


@dataclass(frozen=True)
class ExportResult:
    output_dir: Path
    precise_gps: bool
    observation_count: int
    evidence_files: list[Path]
    operator_notes: list[tuple[str, str]]  # (observation id, note)


# --- reading the session -----------------------------------------------------------------------------


def _session_row(db: sqlite3.Connection, session_id: str) -> sqlite3.Row:
    row = db.execute("SELECT * FROM capture_sessions WHERE id = ?", (session_id,)).fetchone()
    if row is None:
        raise ExportError(f"Capture session '{session_id}' was not found in the database.")
    return row


def _session_observation_ids(db: sqlite3.Connection, session_id: str) -> list[str]:
    rows = db.execute(
        "SELECT id FROM observations WHERE capture_session_id = ? ORDER BY observed_at, created_at, id",
        (session_id,),
    ).fetchall()
    if not rows:
        raise ExportError(f"Capture session '{session_id}' has no observations to export.")
    return [row["id"] for row in rows]


def _evidence_source(db: sqlite3.Connection, evidence_dir: Path, observation_id: str) -> tuple[Path | None, str]:
    """The evidence file of an observation (None if it is missing), and a description for error messages."""
    row = db.execute(
        "SELECT a.storage_path FROM observations o JOIN evidence_assets a ON a.id = o.evidence_asset_id "
        "WHERE o.id = ?",
        (observation_id,),
    ).fetchone()
    if row is None:
        return None, f"{observation_id}: it has no evidence image recorded"
    path = safe_evidence_path(evidence_dir, row["storage_path"])
    if path is None or not path.is_file():
        return None, f"{observation_id}: evidence file '{row['storage_path']}' is missing from {evidence_dir}"
    return path, ""


def _find_evidence_files(db: sqlite3.Connection, evidence_dir: Path, observation_ids: list[str]) -> dict[str, Path]:
    """Every observation's evidence file, or one error listing all the missing ones."""
    found: dict[str, Path] = {}
    problems: list[str] = []
    for observation_id in observation_ids:
        path, problem = _evidence_source(db, evidence_dir, observation_id)
        if path is None:
            problems.append(problem)
        else:
            found[observation_id] = path
    if problems:
        raise ExportError("Cannot export: evidence is missing for " + "; ".join(problems))
    return found


# --- building the JSON -------------------------------------------------------------------------------


def _round_coordinate(value: float | None, precise_gps: bool) -> float | None:
    if value is None or precise_gps:
        return value
    return round(value, COORDINATE_DECIMALS)


def _timestamp(moment: datetime) -> str:
    return moment.astimezone(UTC).strftime(TIMESTAMP_FORMAT)


def _observation_json(detail: ObservationDetail, evidence_file: Path, precise_gps: bool) -> dict:
    exported = detail.model_copy(
        update={
            "latitude": _round_coordinate(detail.latitude, precise_gps),
            "longitude": _round_coordinate(detail.longitude, precise_gps),
            "evidence_url": f"{EVIDENCE_FOLDER_NAME}/{evidence_file.name}",
        }
    )
    return exported.model_dump(by_alias=True, mode="json")


def _detection_from(detail: ObservationDetail) -> Detection | None:
    stored = detail.detection
    if stored is None:
        return None
    return Detection(
        detection_id=stored["detectionId"],
        label=stored["label"],
        class_key=stored["classKey"],
        score=stored["score"],
        bbox=stored["bbox"],
    )


def _inference_from(detail: ObservationDetail, detection: Detection | None) -> InferenceResult | None:
    stored = detail.inference
    if stored is None:
        return None
    return InferenceResult(
        inference_id=stored["inferenceId"],
        capture_session_id=stored["captureSessionId"],
        frame_timestamp=stored["frameTimestamp"],
        model=ModelInfo(
            provider=stored["modelProvider"] or UNKNOWN_VALUE,
            name=stored["modelName"] or UNKNOWN_VALUE,
            version=stored["modelVersion"] or UNKNOWN_VALUE,
        ),
        compute_device=stored["computeDevice"] or UNKNOWN_VALUE,
        prompt_set_id=stored["promptSetId"] or UNKNOWN_VALUE,
        prompt_set_version=stored["promptSetVersion"] or UNKNOWN_VALUE,
        inference_ms=stored["inferenceMs"] or 0,
        status=stored["status"],
        detections=[detection] if detection else [],
    )


def _inferences_and_detections(details: list[ObservationDetail]) -> tuple[list[dict], list[dict]]:
    """One entry per linked inference and per linked detection. Other boxes on the same frame are left out."""
    inferences: dict[str, InferenceResult] = {}
    detections: dict[str, dict] = {}
    for detail in details:
        detection = _detection_from(detail)
        inference = _inference_from(detail, detection)
        if inference is None:
            continue
        existing = inferences.get(inference.inference_id)
        if existing is None:
            inferences[inference.inference_id] = inference
        elif detection and detection.detection_id not in {d.detection_id for d in existing.detections}:
            existing.detections.append(detection)
        if detection:
            flat = detection.model_dump(by_alias=True, mode="json")
            detections[detection.detection_id] = {"inferenceId": inference.inference_id, **flat}
    return (
        [inference.model_dump(by_alias=True, mode="json") for inference in inferences.values()],
        list(detections.values()),
    )


def _telemetry_used(db: sqlite3.Connection, session_id: str, details: list[ObservationDetail], precise_gps: bool) -> list[dict]:
    """The GPS points the exported observations took their position from."""
    used_positions = {(d.latitude, d.longitude) for d in details if d.latitude is not None and d.longitude is not None}
    rows = db.execute(
        "SELECT * FROM telemetry_points WHERE capture_session_id = ? ORDER BY received_at, id", (session_id,)
    ).fetchall()
    points = []
    for row in rows:
        if (row["latitude"], row["longitude"]) not in used_positions:
            continue
        point = TelemetryPoint(
            captured_at=row["captured_at"],
            received_at=row["received_at"],
            latitude=_round_coordinate(row["latitude"], precise_gps),
            longitude=_round_coordinate(row["longitude"], precise_gps),
            accuracy_m=row["accuracy_m"],
            heading_deg=row["heading_deg"],
        )
        points.append(point.model_dump(by_alias=True, mode="json"))
    return points


def _session_json(row: sqlite3.Row) -> dict:
    """The session without the device label (it names a person's phone) and without an exact last position."""
    session = CaptureSessionStatus(
        session_id=row["id"],
        status=row["status"],
        transport=row["transport"],
        device_label=None,
        created_at=row["created_at"],
        started_at=row["started_at"],
        ended_at=row["ended_at"],
        last_telemetry=None,
    )
    return session.model_dump(by_alias=True, mode="json")


def _session_date(row: sqlite3.Row) -> str:
    return (row["started_at"] or row["created_at"] or "")[:DATE_LENGTH]


def _precision_json(precise_gps: bool) -> dict:
    return {"mode": "precise"} if precise_gps else {"mode": "rounded", "decimals": COORDINATE_DECIMALS}


def _domain_packs_json() -> list[dict]:
    return [pack.model_dump(by_alias=True, mode="json") for pack in load_packs().values()]


# --- writing the files -------------------------------------------------------------------------------


def _write_files(output_dir: Path, document: dict, evidence_files: list[Path]) -> None:
    evidence_out = output_dir / EVIDENCE_FOLDER_NAME
    output_dir.mkdir(parents=True, exist_ok=True)
    if evidence_out.exists():
        shutil.rmtree(evidence_out)  # nothing from an earlier export may stay behind
    evidence_out.mkdir()
    for source in evidence_files:
        shutil.copyfile(source, evidence_out / source.name)
    (output_dir / SESSION_FILE_NAME).write_text(json.dumps(document, indent=2, ensure_ascii=False) + "\n")


def export_session(
    db: sqlite3.Connection,
    evidence_dir: Path,
    output_dir: Path,
    session_id: str,
    *,
    precise_gps: bool = False,
    clock: Callable[[], datetime] = lambda: datetime.now(UTC),
) -> ExportResult:
    """Validate everything first, then write; a failed export leaves the output folder untouched."""
    session = _session_row(db, session_id)
    observation_ids = _session_observation_ids(db, session_id)
    evidence_by_observation = _find_evidence_files(db, evidence_dir, observation_ids)

    details = [get_detail(db, observation_id) for observation_id in observation_ids]
    inferences, detections = _inferences_and_detections(details)
    document = {
        "exportedAt": _timestamp(clock()),
        "sessionDate": _session_date(session),
        "coordinatePrecision": _precision_json(precise_gps),
        "session": _session_json(session),
        "observations": [
            _observation_json(detail, evidence_by_observation[detail.id], precise_gps) for detail in details
        ],
        "inferences": inferences,
        "detections": detections,
        "reviewHistory": [action.model_dump(by_alias=True, mode="json") for d in details for action in d.review_history],
        "telemetryUsed": _telemetry_used(db, session_id, details, precise_gps),
        "domainPacks": _domain_packs_json(),
        # Seed records are never exported: their photos may be web images the founder does not own.
        "seed": [],
    }
    evidence_files = list(dict.fromkeys(evidence_by_observation.values()))
    _write_files(output_dir, document, evidence_files)
    return ExportResult(
        output_dir=output_dir,
        precise_gps=precise_gps,
        observation_count=len(details),
        evidence_files=[output_dir / EVIDENCE_FOLDER_NAME / path.name for path in evidence_files],
        operator_notes=[(d.id, d.operator_note) for d in details if d.operator_note],
    )


# --- the command line --------------------------------------------------------------------------------


def _print_report(result: ExportResult) -> None:
    print(f"Exported {result.observation_count} observation(s) to {result.output_dir}.")
    if result.precise_gps:
        print("Coordinates: exact coordinates (--precise-gps). Think before publishing them.")
    else:
        print(f"Coordinates: rounded to {COORDINATE_DECIMALS} decimals (about 100 m).")
    print("\nCheck each evidence file for faces, number plates and personal details before publishing:")
    for path in result.evidence_files:
        print(f"  {path}")
    if result.operator_notes:
        print("\nCheck these operator notes for personal details:")
        for observation_id, note in result.operator_notes:
            print(f"  {observation_id}: {note}")


def _parse_arguments(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Export one capture session for the hosted showcase.")
    parser.add_argument("--session", required=True, help="the capture session id to export")
    parser.add_argument("--precise-gps", action="store_true", help="keep exact coordinates (default: round to 3 decimals)")
    return parser.parse_args(argv)


def main(
    argv: list[str] | None = None,
    *,
    connection: sqlite3.Connection | None = None,
    evidence_dir: Path | None = None,
    output_dir: Path | None = None,
    clock: Callable[[], datetime] = lambda: datetime.now(UTC),
) -> int:
    """Returns the exit code. The keyword arguments let tests point it at a temporary database."""
    arguments = _parse_arguments(sys.argv[1:] if argv is None else argv)
    settings = Settings.from_env()
    db = connection or get_connection(settings.db_path)
    try:
        result = export_session(
            db,
            evidence_dir or settings.evidence_dir,
            output_dir or DEFAULT_OUTPUT_DIR,
            arguments.session,
            precise_gps=arguments.precise_gps,
            clock=clock,
        )
    except ExportError as error:
        print(f"Export failed: {error}", file=sys.stderr)
        return 1
    _print_report(result)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
