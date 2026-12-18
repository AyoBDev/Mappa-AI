from fastapi.testclient import TestClient

from tests.test_demo_reset import CONFIRM, reset


def test_reset_ends_open_sessions_and_removes_demo_sessions(seeded_client, seeded_db) -> None:
    seeded_db.execute("INSERT INTO capture_sessions (id, status, is_demo) VALUES ('S-LIVE', 'paired', 0)")
    seeded_db.execute("INSERT INTO capture_sessions (id, status, is_demo) VALUES ('S-DEMO', 'paired', 1)")
    seeded_db.commit()
    reset(seeded_client, confirm=CONFIRM)
    statuses = {r["id"]: r["status"] for r in seeded_db.execute("SELECT id, status FROM capture_sessions")}
    assert statuses == {"S-LIVE": "ended"}
    assert seeded_db.execute("SELECT ended_at FROM capture_sessions").fetchone()[0] is not None


def test_include_live_captures_also_removes_live_sessions_and_their_data(seeded_client, seeded_db) -> None:
    seeded_db.execute("INSERT INTO capture_sessions (id, status) VALUES ('S-LIVE', 'paired')")
    seeded_db.execute(
        "INSERT INTO telemetry_points (id, capture_session_id, received_at, latitude, longitude) "
        "VALUES ('T1', 'S-LIVE', 'now', 8.5, 4.5)"
    )
    seeded_db.execute(
        "INSERT INTO vision_inferences (id, capture_session_id, frame_timestamp) VALUES ('I1', 'S-LIVE', 't')"
    )
    seeded_db.execute("INSERT INTO detections (id, inference_id) VALUES ('X1', 'I1')")
    seeded_db.commit()
    reset(seeded_client, confirm=CONFIRM, includeLiveCaptures=True)
    for table in ("capture_sessions", "telemetry_points", "vision_inferences", "detections"):
        assert seeded_db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] == 0


def test_non_loopback_client_cannot_reset(seeded_client, seeded_db) -> None:
    with TestClient(seeded_client.app, client=("172.20.10.3", 50000)) as lan_client:
        assert reset(lan_client, confirm=CONFIRM).status_code == 403
