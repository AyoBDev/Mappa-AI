"""POST /api/capture-sessions/prerecorded: a session for the prerecorded demo clip (Block G)."""

import sqlite3

from fastapi.testclient import TestClient

from tests.helpers import post_frame, raw
from tests.test_capture import checkerboard_jpeg

PRERECORDED_PATH = "/api/capture-sessions/prerecorded"
PHONE_SECRET_HEADER = "X-Phone-Secret"
CLIP_DEVICE_LABEL = "Prerecorded clip"


def create_clip_session(laptop: TestClient) -> dict:
    response = laptop.post(PRERECORDED_PATH)
    assert response.status_code == 200
    return response.json()


def test_it_creates_a_session_that_is_already_running_on_the_prerecorded_transport(laptop: TestClient) -> None:
    body = create_clip_session(laptop)

    status = laptop.get(f"/api/capture-sessions/{body['sessionId']}").json()
    assert status["status"] == "paired"
    assert status["transport"] == "prerecorded"
    assert status["deviceLabel"] == CLIP_DEVICE_LABEL
    assert status["startedAt"]


def test_only_the_laptop_can_create_one(phone: TestClient) -> None:
    assert phone.post(PRERECORDED_PATH).status_code == 403


def test_no_phone_can_send_telemetry_to_it(laptop: TestClient, phone: TestClient) -> None:
    session_id = create_clip_session(laptop)["sessionId"]

    response = phone.post(
        f"/api/capture-sessions/{session_id}/telemetry",
        json={"latitude": 8.5, "longitude": 4.55},
        headers={PHONE_SECRET_HEADER: "anything"},
    )

    assert response.status_code == 403


def test_it_can_be_ended_like_any_session(laptop: TestClient) -> None:
    session_id = create_clip_session(laptop)["sessionId"]

    ended = laptop.post(f"/api/capture-sessions/{session_id}/end").json()

    assert ended["status"] == "ended"


def test_a_capture_from_it_is_a_prerecorded_clip_observation(
    laptop: TestClient, fake_adapter, db: sqlite3.Connection
) -> None:
    session_id = create_clip_session(laptop)["sessionId"]
    fake_adapter.detections = [raw("pothole", 0.7)]
    frame = checkerboard_jpeg()
    inference = post_frame(laptop, session=session_id, data=frame).json()

    response = laptop.post(
        "/api/observations",
        data={
            "inferenceId": inference["inferenceId"],
            "captureSessionId": session_id,
            "observedAt": inference["frameTimestamp"],
            "detectionId": inference["detections"][0]["detectionId"],
        },
        files={"frame": ("frame.jpg", frame, "image/jpeg")},
    )

    saved = db.execute("SELECT source_type FROM observations WHERE id = ?", (response.json()["id"],)).fetchone()
    assert saved["source_type"] == "prerecorded_clip"
