import json
import sqlite3
import threading
from pathlib import Path

from fastapi.testclient import TestClient

from app.config import Settings
from app.schemas import InferenceResult
from app.vision.unavailable import UnavailableAdapter
from tests.fakes import FakeVisionAdapter
from tests.helpers import post_frame, raw

LIMITATION = "Visual candidate only; requires human review."
MAX_SIDE = 800


def count(db: sqlite3.Connection, table: str) -> int:
    return db.execute(f"SELECT COUNT(*) AS n FROM {table}").fetchone()["n"]


def test_response_validates_against_inference_result(client: TestClient, fake_adapter: FakeVisionAdapter) -> None:
    fake_adapter.detections = [raw("pothole", 0.61), raw("water", 0.4, (0.5, 0.5, 0.2, 0.2))]
    response = post_frame(client)
    assert response.status_code == 200
    result = InferenceResult.model_validate(response.json())
    assert result.status == "completed"
    assert result.capture_session_id == "test"
    assert result.frame_timestamp == "2026-12-18T10:00:00Z"
    assert result.model.name == "fake-detector"
    assert result.compute_device == "cpu"
    assert result.prompt_set_id == "government"
    assert result.prompt_set_version == "1.2.0"
    assert result.inference_ms >= 0
    assert [d.score for d in result.detections] == [0.61, 0.4]
    assert all(d.limitations == [LIMITATION] for d in result.detections)
    assert all(d.detection_id for d in result.detections)


def test_response_uses_camel_case_keys(client: TestClient, fake_adapter: FakeVisionAdapter) -> None:
    fake_adapter.detections = [raw("pothole")]
    body = post_frame(client).json()
    assert {"inferenceId", "captureSessionId", "frameTimestamp", "computeDevice", "promptSetId",
            "promptSetVersion", "inferenceMs", "detections", "model"} <= set(body)
    assert {"detectionId", "classKey", "bbox", "limitations"} <= set(body["detections"][0])


def test_every_bbox_value_is_within_zero_and_one(client: TestClient, fake_adapter: FakeVisionAdapter) -> None:
    fake_adapter.detections = [raw("pothole", box=(-0.05, 0.9, 1.2, 0.3)), raw("water", box=(0.0, 0.0, 1.0, 1.0))]
    detections = post_frame(client).json()["detections"]
    assert len(detections) == 2
    for detection in detections:
        assert all(0 <= value <= 1 for value in detection["bbox"].values())
    assert detections[0]["bbox"]["x"] == 0


def test_stores_one_inference_row_and_one_row_per_detection(
    client: TestClient, db: sqlite3.Connection, fake_adapter: FakeVisionAdapter
) -> None:
    fake_adapter.detections = [raw("pothole"), raw("water"), raw("street light")]
    body = post_frame(client).json()
    assert count(db, "vision_inferences") == 1
    assert count(db, "detections") == 3
    inference = db.execute("SELECT * FROM vision_inferences").fetchone()
    assert inference["id"] == body["inferenceId"]
    assert inference["status"] == "completed"
    assert inference["model_name"] == "fake-detector"
    assert inference["compute_device"] == "cpu"
    assert inference["prompt_set_id"] == "government"
    assert inference["capture_session_id"] == "test"
    assert json.loads(inference["raw_response"])
    stored_ids = {row["id"] for row in db.execute("SELECT id FROM detections")}
    assert stored_ids == {d["detectionId"] for d in body["detections"]}


def test_no_image_is_stored(client: TestClient, db: sqlite3.Connection, settings: Settings, fake_adapter: FakeVisionAdapter) -> None:
    fake_adapter.detections = [raw("pothole")]
    post_frame(client)
    assert count(db, "evidence_assets") == 0
    assert list(Path(settings.evidence_dir).iterdir()) == []


def test_zero_detections_gives_status_empty(client: TestClient, db: sqlite3.Connection) -> None:
    body = post_frame(client).json()
    assert body["status"] == "empty"
    assert body["detections"] == []
    assert db.execute("SELECT status FROM vision_inferences").fetchone()["status"] == "empty"


def test_not_configured_adapter_returns_no_boxes(settings: Settings) -> None:
    from app.main import create_app
    from tests.conftest import LOOPBACK_PEER, fixed_clock

    app = create_app(settings, clock=fixed_clock, vision_adapter=UnavailableAdapter())
    with TestClient(app, client=LOOPBACK_PEER) as client:
        body = post_frame(client).json()
    assert body["status"] == "not_configured"
    assert body["detections"] == []


def test_prompts_sent_to_adapter_come_from_the_requested_pack(
    client: TestClient, fake_adapter: FakeVisionAdapter
) -> None:
    post_frame(client, pack="telecom")
    _, prompts = fake_adapter.calls[0]
    # The pack's own prompts come first; the shared road-user prompts follow (see test_road_users.py).
    assert [p.phrase for p in prompts][:6] == [
        "utility pole", "telecommunications cabinet", "antenna", "overhead cable", "street light", "road excavation",
    ]


def test_large_frame_is_resized_so_long_side_is_at_most_800(
    client: TestClient, fake_adapter: FakeVisionAdapter
) -> None:
    post_frame(client, size=(1600, 1200))
    assert fake_adapter.calls[0][0] == (MAX_SIDE, 600)


def test_small_frame_is_not_upscaled(client: TestClient, fake_adapter: FakeVisionAdapter) -> None:
    post_frame(client, size=(320, 240))
    assert fake_adapter.calls[0][0] == (320, 240)


def test_second_call_while_busy_gets_429_busy(client: TestClient, fake_adapter: FakeVisionAdapter) -> None:
    fake_adapter.release.clear()
    first: dict = {}
    thread = threading.Thread(target=lambda: first.update(response=post_frame(client)))
    thread.start()
    try:
        assert fake_adapter.entered.wait(timeout=5)
        second = post_frame(client)
    finally:
        fake_adapter.release.set()
        thread.join(timeout=5)
    assert second.status_code == 429
    assert second.json()["error"]["code"] == "busy"
    assert first["response"].status_code == 200


def test_lock_is_released_after_a_call(client: TestClient) -> None:
    assert post_frame(client).status_code == 200
    assert post_frame(client).status_code == 200


def test_adapter_exception_gives_status_error_and_server_stays_up(
    client: TestClient, db: sqlite3.Connection, fake_adapter: FakeVisionAdapter
) -> None:
    fake_adapter.error = RuntimeError("model blew up")
    response = post_frame(client)
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "error"
    assert body["detections"] == []
    assert db.execute("SELECT status FROM vision_inferences").fetchone()["status"] == "error"
    fake_adapter.error = None
    fake_adapter.detections = [raw("pothole")]
    assert post_frame(client).json()["status"] == "completed"


def test_model_still_loading_gives_503_model_loading(client: TestClient, fake_adapter: FakeVisionAdapter) -> None:
    fake_adapter.status = "loading"
    response = post_frame(client)
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "model_loading"
    assert fake_adapter.calls == []


def test_adapter_in_error_state_reports_status_error_without_boxes(
    client: TestClient, fake_adapter: FakeVisionAdapter
) -> None:
    fake_adapter.status = "error"
    body = post_frame(client).json()
    assert body["status"] == "error"
    assert body["detections"] == []
    assert fake_adapter.calls == []


def test_unknown_domain_pack_is_404(client: TestClient) -> None:
    response = post_frame(client, pack="military")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_unreadable_image_is_400_invalid_image(client: TestClient) -> None:
    response = post_frame(client, data=b"not an image")
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "invalid_image"


def test_missing_frame_is_422(client: TestClient) -> None:
    response = client.post(
        "/api/vision/infer-frame",
        data={"captureSessionId": "t", "frameTimestamp": "2026-12-18T10:00:00Z", "domainPackId": "government"},
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_non_loopback_client_is_forbidden(app, fake_adapter: FakeVisionAdapter) -> None:
    with TestClient(app, client=("172.20.10.3", 50000)) as lan_client:
        response = post_frame(lan_client)
    assert response.status_code == 403
    assert fake_adapter.calls == []
