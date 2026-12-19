import json
import sqlite3

from fastapi.testclient import TestClient

from tests.conftest import insert_observation
from tests.fakes import FakeVisionAdapter
from tests.helpers import post_frame, raw


def test_list_is_newest_first_and_has_camel_case_fields(client: TestClient, db: sqlite3.Connection) -> None:
    insert_observation(db, "L-001", "streetlight_candidate", "streetlight candidate")
    db.execute("UPDATE observations SET observed_at = '2026-12-18T09:00:00+00:00' WHERE id = 'L-001'")
    insert_observation(db, "L-002", "drainage_candidate", "drainage channel candidate")
    db.commit()
    body = client.get("/api/observations").json()
    assert [o["id"] for o in body] == ["L-002", "L-001"]
    first = body[0]
    assert {"sourceType", "observedAt", "locationSource", "classKey", "originalClassKey", "reviewState",
            "isSynthetic", "evidenceUrl"} <= set(first)
    assert first["isSynthetic"] is False


def test_list_filters_by_session_status_and_synthetic(client: TestClient, db: sqlite3.Connection) -> None:
    insert_observation(db, "F-001", "streetlight_candidate", "s", capture_session_id="S1")
    insert_observation(db, "F-002", "streetlight_candidate", "s", capture_session_id="S2", review_state="confirmed")
    insert_observation(db, "F-003", "streetlight_candidate", "s", is_synthetic=1, source_type="synthetic_demo")
    ids = lambda **params: sorted(o["id"] for o in client.get("/api/observations", params=params).json())  # noqa: E731
    assert ids(sessionId="S1") == ["F-001"]
    assert ids(status="confirmed") == ["F-002"]
    assert ids(includeSynthetic="false") == ["F-001", "F-002"]
    assert ids() == ["F-001", "F-002", "F-003"]


def test_list_supports_limit_and_offset(client: TestClient, db: sqlite3.Connection) -> None:
    for number in range(1, 5):
        insert_observation(db, f"P-00{number}", "streetlight_candidate", "s")
    page = client.get("/api/observations", params={"limit": 2, "offset": 1}).json()
    assert len(page) == 2


def test_list_marks_evidence_url_when_evidence_exists(client: TestClient, db: sqlite3.Connection) -> None:
    insert_observation(db, "E-001", "streetlight_candidate", "s")
    assert client.get("/api/observations").json()[0]["evidenceUrl"] is None
    db.execute("INSERT INTO evidence_assets (id, storage_path, sha256) VALUES ('EV1', 'x.jpg', 'h')")
    db.execute("UPDATE observations SET evidence_asset_id = 'EV1' WHERE id = 'E-001'")
    db.commit()
    assert client.get("/api/observations").json()[0]["evidenceUrl"] == "/api/evidence/EV1"


def test_detail_includes_inference_and_detection(
    client: TestClient, db: sqlite3.Connection, fake_adapter: FakeVisionAdapter
) -> None:
    fake_adapter.detections = [raw("pothole", 0.61)]
    result = post_frame(client).json()
    detection = result["detections"][0]
    insert_observation(db, "D-100", detection["classKey"], detection["label"])
    db.execute(
        "UPDATE observations SET inference_id = ?, detection_id = ? WHERE id = 'D-100'",
        (result["inferenceId"], detection["detectionId"]),
    )
    db.commit()
    detail = client.get("/api/observations/D-100").json()
    assert detail["inference"]["modelName"] == "fake-detector"
    assert detail["inference"]["computeDevice"] == "cpu"
    assert detail["inference"]["inferenceMs"] >= 0
    assert detail["detection"]["score"] == 0.61
    assert detail["detection"]["bbox"] == json.loads(
        db.execute("SELECT bbox FROM detections").fetchone()["bbox"]
    )
    assert detail["reviewHistory"] == []


def test_detail_unknown_id_is_404(client: TestClient) -> None:
    assert client.get("/api/observations/NOPE").status_code == 404
