"""export_showcase: one capture session written out as static files for the hosted showcase.

Every row here is made-up test data (placeholder ids, a fixed point in the open sea off a made-up coast),
never a real record.
"""

from __future__ import annotations

import json
import sqlite3
from datetime import UTC, datetime
from pathlib import Path

import pytest

from app.schemas import (
    CaptureSessionStatus,
    Detection,
    DomainPack,
    InferenceResult,
    ObservationDetail,
    ReviewAction,
    TelemetryPoint,
)
from scripts.export_showcase import (
    COORDINATE_DECIMALS,
    ExportError,
    export_session,
    main,
)

EXPORT_TIME = datetime(2026, 12, 19, 12, 0, 0, tzinfo=UTC)
SESSION_ID = "session-main"
OTHER_SESSION_ID = "session-other"
# A made-up point with more than three decimals, so rounding is visible.
TEST_LATITUDE = 1.234567
TEST_LONGITUDE = 2.345678
ROUNDED_LATITUDE = 1.235
ROUNDED_LONGITUDE = 2.346
JPEG_BYTES = b"\xff\xd8 fake jpeg bytes for the test \xff\xd9"


def fixed_clock() -> datetime:
    return EXPORT_TIME


def add_session(db: sqlite3.Connection, session_id: str = SESSION_ID) -> None:
    db.execute(
        "INSERT INTO capture_sessions (id, device_label, status, transport, created_at, started_at, ended_at) "
        "VALUES (?, 'Test phone model', 'ended', 'webrtc_local', '2026-12-18T10:00:00Z', "
        "'2026-12-18T10:01:00Z', '2026-12-18T10:30:00Z')",
        (session_id,),
    )
    db.commit()


def add_telemetry(db: sqlite3.Connection, session_id: str, latitude: float, longitude: float) -> None:
    db.execute(
        "INSERT INTO telemetry_points (id, capture_session_id, captured_at, received_at, latitude, longitude, "
        "accuracy_m, heading_deg) VALUES (?, ?, '2026-12-18T10:05:00Z', '2026-12-18T10:05:01Z', ?, ?, 8.0, 90.0)",
        (f"tp-{session_id}-{latitude}-{longitude}", session_id, latitude, longitude),
    )
    db.commit()


def add_observation(
    db: sqlite3.Connection,
    evidence_dir: Path,
    observation_id: str,
    *,
    session_id: str | None = SESSION_ID,
    latitude: float | None = TEST_LATITUDE,
    longitude: float | None = TEST_LONGITUDE,
    is_synthetic: bool = False,
    write_evidence_file: bool = True,
) -> None:
    """One observation with its inference, a linked detection, an unlinked detection, evidence and one review."""
    inference_id = f"inf-{observation_id}"
    detection_id = f"det-{observation_id}"
    asset_id = f"asset-{observation_id}"
    file_name = f"{observation_id}.jpg"
    db.execute(
        "INSERT INTO vision_inferences (id, capture_session_id, frame_timestamp, model_provider, model_name, "
        "model_version, compute_device, prompt_set_id, prompt_set_version, inference_ms, status, raw_response, "
        "created_at) VALUES (?, ?, '2026-12-18T10:05:00Z', 'transformers', 'grounding-dino-tiny', 'test-1', "
        "'mps', 'government', '1.2.0', 1100, 'completed', '{\"secret\": \"raw model output\"}', "
        "'2026-12-18T10:05:01Z')",
        (inference_id, session_id),
    )
    bbox = json.dumps({"x": 0.1, "y": 0.2, "width": 0.3, "height": 0.4})
    for detection, label in ((detection_id, "possible pothole"), (f"{detection_id}-other", "person")):
        db.execute(
            "INSERT INTO detections (id, inference_id, label, class_key, score, bbox, created_at) "
            "VALUES (?, ?, ?, 'pothole_candidate', 0.5, ?, '2026-12-18T10:05:01Z')",
            (detection, inference_id, label, bbox),
        )
    db.execute(
        "INSERT INTO evidence_assets (id, storage_path, media_type, sha256, width, height, captured_at, created_at) "
        "VALUES (?, ?, 'image/jpeg', 'abc123', 640, 480, '2026-12-18T10:05:00Z', '2026-12-18T10:05:02Z')",
        (asset_id, file_name),
    )
    db.execute(
        "INSERT INTO observations (id, source_type, capture_session_id, inference_id, detection_id, "
        "evidence_asset_id, observed_at, latitude, longitude, location_accuracy_m, location_source, class_key, "
        "label, original_class_key, operator_note, review_state, is_synthetic, created_at) "
        "VALUES (?, 'live_phone', ?, ?, ?, ?, '2026-12-18T10:05:00Z', ?, ?, 8.0, ?, 'pothole_candidate', "
        "'possible pothole', 'pothole_candidate', 'Test note', 'confirmed', ?, '2026-12-18T10:05:02Z')",
        (
            observation_id,
            session_id,
            inference_id,
            detection_id,
            asset_id,
            latitude,
            longitude,
            "gps" if latitude is not None else "none",
            int(is_synthetic),
        ),
    )
    db.execute(
        "INSERT INTO review_actions (id, observation_id, action, previous_state, new_state, previous_class_key, "
        "new_class_key, note, reviewer, created_at) VALUES (?, ?, 'confirm', 'needs_review', 'confirmed', "
        "'pothole_candidate', 'pothole_candidate', 'Looks right', 'demo-reviewer', '2026-12-18T10:10:00Z')",
        (f"rev-{observation_id}", observation_id),
    )
    db.commit()
    if write_evidence_file:
        (evidence_dir / file_name).write_bytes(JPEG_BYTES)


@pytest.fixture
def output_dir(tmp_path: Path) -> Path:
    return tmp_path / "showcase"


@pytest.fixture
def exported_session(connection: sqlite3.Connection, evidence_dir: Path) -> sqlite3.Connection:
    """A session with one observation, ready to export."""
    add_session(connection)
    add_observation(connection, evidence_dir, "obs-1")
    return connection


def run_export(
    connection: sqlite3.Connection,
    evidence_dir: Path,
    output_dir: Path,
    *,
    session_id: str = SESSION_ID,
    precise_gps: bool = False,
) -> dict:
    export_session(
        connection,
        evidence_dir,
        output_dir,
        session_id,
        precise_gps=precise_gps,
        clock=fixed_clock,
    )
    return json.loads((output_dir / "session.json").read_text())


# --- coordinates -------------------------------------------------------------------------------------


def test_coordinates_are_rounded_to_three_decimals_by_default(exported_session, evidence_dir, output_dir) -> None:
    exported = run_export(exported_session, evidence_dir, output_dir)

    observation = exported["observations"][0]
    assert observation["latitude"] == ROUNDED_LATITUDE
    assert observation["longitude"] == ROUNDED_LONGITUDE
    assert COORDINATE_DECIMALS == 3


def test_the_json_records_that_coordinates_were_rounded(exported_session, evidence_dir, output_dir) -> None:
    exported = run_export(exported_session, evidence_dir, output_dir)

    assert exported["coordinatePrecision"] == {"mode": "rounded", "decimals": 3}


def test_precise_gps_keeps_the_exact_coordinates(exported_session, evidence_dir, output_dir) -> None:
    exported = run_export(exported_session, evidence_dir, output_dir, precise_gps=True)

    observation = exported["observations"][0]
    assert observation["latitude"] == TEST_LATITUDE
    assert observation["longitude"] == TEST_LONGITUDE


def test_the_json_records_that_coordinates_are_precise(exported_session, evidence_dir, output_dir) -> None:
    exported = run_export(exported_session, evidence_dir, output_dir, precise_gps=True)

    assert exported["coordinatePrecision"] == {"mode": "precise"}


def test_an_observation_with_no_location_stays_without_one(connection, evidence_dir, output_dir) -> None:
    add_session(connection)
    add_observation(connection, evidence_dir, "obs-none", latitude=None, longitude=None)

    exported = run_export(connection, evidence_dir, output_dir)

    observation = exported["observations"][0]
    assert observation["latitude"] is None
    assert observation["longitude"] is None
    assert observation["locationSource"] == "none"


# --- what is included --------------------------------------------------------------------------------


def test_only_observations_of_the_given_session_are_exported(connection, evidence_dir, output_dir) -> None:
    add_session(connection)
    add_session(connection, OTHER_SESSION_ID)
    add_observation(connection, evidence_dir, "obs-mine")
    add_observation(connection, evidence_dir, "obs-theirs", session_id=OTHER_SESSION_ID)
    add_observation(connection, evidence_dir, "D-001", session_id=None, is_synthetic=True)

    exported = run_export(connection, evidence_dir, output_dir)

    assert [observation["id"] for observation in exported["observations"]] == ["obs-mine"]


def test_only_inferences_and_detections_linked_to_exported_observations_are_included(
    connection, evidence_dir, output_dir
) -> None:
    add_session(connection)
    add_session(connection, OTHER_SESSION_ID)
    add_observation(connection, evidence_dir, "obs-mine")
    add_observation(connection, evidence_dir, "obs-theirs", session_id=OTHER_SESSION_ID)

    exported = run_export(connection, evidence_dir, output_dir)

    assert [inference["inferenceId"] for inference in exported["inferences"]] == ["inf-obs-mine"]
    # The frame also held a second box ("person") that no exported observation refers to.
    assert [detection["detectionId"] for detection in exported["detections"]] == ["det-obs-mine"]
    assert [d["detectionId"] for d in exported["inferences"][0]["detections"]] == ["det-obs-mine"]


def test_the_raw_model_response_is_not_exported(exported_session, evidence_dir, output_dir) -> None:
    run_export(exported_session, evidence_dir, output_dir)

    assert "raw model output" not in (output_dir / "session.json").read_text()


def test_review_history_is_exported_with_its_observation(exported_session, evidence_dir, output_dir) -> None:
    exported = run_export(exported_session, evidence_dir, output_dir)

    history = exported["reviewHistory"]
    assert [(row["observationId"], row["action"], row["newState"]) for row in history] == [
        ("obs-1", "confirm", "confirmed")
    ]
    assert exported["observations"][0]["reviewHistory"][0]["note"] == "Looks right"


def test_synthetic_flags_are_kept(connection, evidence_dir, output_dir) -> None:
    add_session(connection)
    add_observation(connection, evidence_dir, "obs-clip", is_synthetic=True)

    exported = run_export(connection, evidence_dir, output_dir)

    assert exported["observations"][0]["isSynthetic"] is True


def test_seed_records_are_never_exported(connection, evidence_dir, output_dir) -> None:
    """Seed photos may be web images the founder does not own, so the export carries none of them."""
    add_session(connection)
    add_observation(connection, evidence_dir, "obs-mine")
    add_observation(connection, evidence_dir, "D-002", session_id=None, is_synthetic=True)

    exported = run_export(connection, evidence_dir, output_dir)

    assert exported["seed"] == []
    assert not (output_dir / "evidence" / "D-002.jpg").exists()


def test_the_session_record_hides_the_device_label_and_the_last_exact_position(
    exported_session, evidence_dir, output_dir
) -> None:
    add_telemetry(exported_session, SESSION_ID, TEST_LATITUDE, TEST_LONGITUDE)

    exported = run_export(exported_session, evidence_dir, output_dir)

    session = exported["session"]
    assert session["sessionId"] == SESSION_ID
    assert session["deviceLabel"] is None
    assert session["lastTelemetry"] is None


def test_the_export_records_its_own_time_and_the_session_date(exported_session, evidence_dir, output_dir) -> None:
    exported = run_export(exported_session, evidence_dir, output_dir)

    assert exported["exportedAt"] == "2026-12-19T12:00:00Z"
    assert exported["sessionDate"] == "2026-12-18"


def test_telemetry_used_holds_only_the_points_the_observations_use_and_rounds_them(
    exported_session, evidence_dir, output_dir
) -> None:
    add_telemetry(exported_session, SESSION_ID, TEST_LATITUDE, TEST_LONGITUDE)
    add_telemetry(exported_session, SESSION_ID, 9.876543, 8.765432)  # a point no observation used

    exported = run_export(exported_session, evidence_dir, output_dir)

    assert [(p["latitude"], p["longitude"]) for p in exported["telemetryUsed"]] == [
        (ROUNDED_LATITUDE, ROUNDED_LONGITUDE)
    ]


def test_domain_packs_are_included(exported_session, evidence_dir, output_dir) -> None:
    exported = run_export(exported_session, evidence_dir, output_dir)

    assert {pack["id"] for pack in exported["domainPacks"]} == {"government", "insurance", "telecom", "emergency"}


# --- evidence files ----------------------------------------------------------------------------------


def test_only_the_exported_observations_evidence_files_are_copied(connection, evidence_dir, output_dir) -> None:
    add_session(connection)
    add_session(connection, OTHER_SESSION_ID)
    add_observation(connection, evidence_dir, "obs-mine")
    add_observation(connection, evidence_dir, "obs-theirs", session_id=OTHER_SESSION_ID)

    run_export(connection, evidence_dir, output_dir)

    assert sorted(path.name for path in (output_dir / "evidence").iterdir()) == ["obs-mine.jpg"]
    assert (output_dir / "evidence" / "obs-mine.jpg").read_bytes() == JPEG_BYTES


def test_the_observation_points_at_its_copied_file(exported_session, evidence_dir, output_dir) -> None:
    exported = run_export(exported_session, evidence_dir, output_dir)

    assert exported["observations"][0]["evidenceUrl"] == "evidence/obs-1.jpg"


def test_a_file_left_by_an_earlier_export_is_removed(exported_session, evidence_dir, output_dir) -> None:
    (output_dir / "evidence").mkdir(parents=True)
    (output_dir / "evidence" / "left-over.jpg").write_bytes(JPEG_BYTES)

    run_export(exported_session, evidence_dir, output_dir)

    assert not (output_dir / "evidence" / "left-over.jpg").exists()


def test_a_missing_evidence_file_fails_with_a_clear_error(connection, evidence_dir, output_dir) -> None:
    add_session(connection)
    add_observation(connection, evidence_dir, "obs-ok")
    add_observation(connection, evidence_dir, "obs-gone", write_evidence_file=False)

    with pytest.raises(ExportError) as raised:
        export_session(connection, evidence_dir, output_dir, SESSION_ID, clock=fixed_clock)

    message = str(raised.value)
    assert "obs-gone" in message
    assert "obs-gone.jpg" in message


def test_a_failed_export_writes_nothing(connection, evidence_dir, output_dir) -> None:
    add_session(connection)
    add_observation(connection, evidence_dir, "obs-ok")
    add_observation(connection, evidence_dir, "obs-gone", write_evidence_file=False)

    with pytest.raises(ExportError):
        export_session(connection, evidence_dir, output_dir, SESSION_ID, clock=fixed_clock)

    assert not output_dir.exists()


def test_an_unknown_session_fails_with_a_clear_error(connection, evidence_dir, output_dir) -> None:
    with pytest.raises(ExportError, match="no-such-session"):
        export_session(connection, evidence_dir, output_dir, "no-such-session", clock=fixed_clock)


def test_a_session_with_no_observations_fails_with_a_clear_error(connection, evidence_dir, output_dir) -> None:
    add_session(connection)

    with pytest.raises(ExportError, match="no observations"):
        export_session(connection, evidence_dir, output_dir, SESSION_ID, clock=fixed_clock)


# --- the shapes --------------------------------------------------------------------------------------


def test_the_output_validates_against_the_api_schemas(exported_session, evidence_dir, output_dir) -> None:
    add_telemetry(exported_session, SESSION_ID, TEST_LATITUDE, TEST_LONGITUDE)

    exported = run_export(exported_session, evidence_dir, output_dir)

    assert set(exported) >= {
        "exportedAt", "sessionDate", "session", "observations", "inferences", "detections",
        "reviewHistory", "telemetryUsed", "domainPacks", "seed", "coordinatePrecision",
    }  # fmt: skip
    CaptureSessionStatus.model_validate(exported["session"])
    for observation in exported["observations"]:
        ObservationDetail.model_validate(observation)
    for inference in exported["inferences"]:
        InferenceResult.model_validate(inference)
    for detection in exported["detections"]:
        Detection.model_validate({key: value for key, value in detection.items() if key != "inferenceId"})
    for action in exported["reviewHistory"]:
        ReviewAction.model_validate(action)
    for point in exported["telemetryUsed"]:
        TelemetryPoint.model_validate(point)
    for pack in exported["domainPacks"]:
        DomainPack.model_validate(pack)


# --- the command line --------------------------------------------------------------------------------


def run_main(
    connection: sqlite3.Connection,
    evidence_dir: Path,
    output_dir: Path,
    *flags: str,
    session_id: str = SESSION_ID,
) -> int:
    return main(
        ["--session", session_id, *flags],
        connection=connection,
        evidence_dir=evidence_dir,
        output_dir=output_dir,
        clock=fixed_clock,
    )


def test_main_prints_the_evidence_files_to_check(exported_session, evidence_dir, output_dir, capsys) -> None:
    exit_code = run_main(exported_session, evidence_dir, output_dir)

    printed = capsys.readouterr().out
    assert exit_code == 0
    assert "obs-1.jpg" in printed
    assert "faces" in printed and "number plates" in printed


def test_main_lists_the_operator_notes_to_check(exported_session, evidence_dir, output_dir, capsys) -> None:
    run_main(exported_session, evidence_dir, output_dir)

    assert "Test note" in capsys.readouterr().out


def test_main_says_which_coordinate_mode_it_used(exported_session, evidence_dir, output_dir, capsys) -> None:
    run_main(exported_session, evidence_dir, output_dir)
    assert "rounded to 3 decimals" in capsys.readouterr().out

    run_main(exported_session, evidence_dir, output_dir, "--precise-gps")
    assert "exact coordinates" in capsys.readouterr().out


def test_main_passes_precise_gps_through(exported_session, evidence_dir, output_dir) -> None:
    run_main(exported_session, evidence_dir, output_dir, "--precise-gps")

    exported = json.loads((output_dir / "session.json").read_text())
    assert exported["coordinatePrecision"] == {"mode": "precise"}


def test_main_reports_a_missing_evidence_file_and_fails(connection, evidence_dir, output_dir, capsys) -> None:
    add_session(connection)
    add_observation(connection, evidence_dir, "obs-gone", write_evidence_file=False)

    exit_code = run_main(connection, evidence_dir, output_dir)

    captured = capsys.readouterr()
    assert exit_code == 1
    assert "obs-gone" in captured.err
    assert not output_dir.exists()
