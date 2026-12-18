"""POST /api/observations: save an analysed frame as an evidence-backed observation (Block F)."""

import hashlib
import io
import sqlite3
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageChops, ImageStat

from app.config import Settings
from app.db import get_connection
from tests.conftest import FIXED_NOW, LAN_PEER, MutableClock
from tests.helpers import post_frame, raw
from tests.session_helpers import create_paired_session

GPS_WINDOW_SECONDS = 30
FRAME_SIZE = (640, 480)
CHECKER_CELL_PX = 16  # aligned to JPEG blocks so a second save loses almost nothing outside the blur
OUTSIDE_BLUR_TOLERANCE = 8  # max per-channel difference allowed outside the blurred region
PERSON_BOX = (0.25, 0.25, 0.25, 0.25)  # x, y, width, height (normalised)


def checkerboard_jpeg(size: tuple[int, int] = FRAME_SIZE) -> bytes:
    """A sharp black and white pattern: any blur inside it is easy to see, and nothing else changes."""
    image = Image.new("RGB", size)
    pixels = image.load()
    for y in range(size[1]):
        for x in range(size[0]):
            on = ((x // CHECKER_CELL_PX) + (y // CHECKER_CELL_PX)) % 2 == 0
            pixels[x, y] = (230, 230, 230) if on else (20, 20, 20)
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=100, subsampling=0)
    return buffer.getvalue()


@pytest.fixture
def database(laptop: TestClient, settings: Settings) -> Iterator[sqlite3.Connection]:
    connection = get_connection(settings.db_path)
    yield connection
    connection.close()


@dataclass
class Scene:
    laptop: TestClient
    session_id: str
    frame: bytes


@pytest.fixture
def scene(laptop: TestClient, phone: TestClient, fake_adapter) -> Scene:
    paired = create_paired_session(laptop, phone)
    fake_adapter.detections = [raw("pothole", 0.7)]
    return Scene(laptop=laptop, session_id=paired.session_id, frame=checkerboard_jpeg())


def infer(scene: Scene, session_id: str | None = None) -> dict:
    response = post_frame(scene.laptop, session=session_id or scene.session_id, data=scene.frame)
    assert response.status_code == 200
    return response.json()


def capture(scene: Scene, inference: dict, *, detection_index: int | None = 0, **fields):
    data = {
        "inferenceId": inference["inferenceId"],
        "captureSessionId": scene.session_id,
        "observedAt": inference["frameTimestamp"],
        **fields,
    }
    if detection_index is not None:
        data["detectionId"] = inference["detections"][detection_index]["detectionId"]
    return scene.laptop.post(
        "/api/observations", data=data, files={"frame": ("frame.jpg", scene.frame, "image/jpeg")}
    )


def add_telemetry(
    database: sqlite3.Connection, session_id: str, seconds_from_now: float, lat: float, lon: float, accuracy: float | None = 9.0
) -> None:
    received = (FIXED_NOW + timedelta(seconds=seconds_from_now)).isoformat()
    database.execute(
        "INSERT INTO telemetry_points (id, capture_session_id, captured_at, received_at, latitude, "
        "longitude, accuracy_m) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (f"t-{seconds_from_now}-{lat}", session_id, received, received, lat, lon, accuracy),
    )
    database.commit()


def row_counts(database: sqlite3.Connection) -> tuple[int, int]:
    observations = database.execute("SELECT COUNT(*) AS n FROM observations").fetchone()["n"]
    assets = database.execute("SELECT COUNT(*) AS n FROM evidence_assets").fetchone()["n"]
    return observations, assets


def evidence_files(settings: Settings) -> list[Path]:
    return sorted(settings.evidence_dir.glob("*")) if settings.evidence_dir.exists() else []


def saved_observation(database: sqlite3.Connection, observation_id: str) -> sqlite3.Row:
    return database.execute("SELECT * FROM observations WHERE id = ?", (observation_id,)).fetchone()


class TestOwnership:
    def test_an_inference_from_another_session_is_refused_and_nothing_is_written(
        self, scene: Scene, laptop: TestClient, phone: TestClient, database, settings
    ) -> None:
        other = create_paired_session(laptop, phone)
        inference = infer(scene, session_id=other.session_id)

        response = capture(scene, inference)

        assert response.status_code == 400
        assert row_counts(database) == (0, 0)
        assert evidence_files(settings) == []

    def test_a_detection_from_another_inference_is_refused_and_nothing_is_written(
        self, scene: Scene, database, settings
    ) -> None:
        first, second = infer(scene), infer(scene)
        data = {
            "inferenceId": first["inferenceId"],
            "captureSessionId": scene.session_id,
            "observedAt": first["frameTimestamp"],
            "detectionId": second["detections"][0]["detectionId"],
        }

        response = scene.laptop.post(
            "/api/observations", data=data, files={"frame": ("f.jpg", scene.frame, "image/jpeg")}
        )

        assert response.status_code == 400
        assert row_counts(database) == (0, 0)
        assert evidence_files(settings) == []

    def test_an_unknown_inference_is_refused(self, scene: Scene, database) -> None:
        inference = {**infer(scene), "inferenceId": "no-such-inference"}

        assert capture(scene, inference, detection_index=None).status_code == 400
        assert row_counts(database) == (0, 0)

    def test_a_frame_that_is_not_an_image_is_refused_and_nothing_is_written(
        self, scene: Scene, database, settings
    ) -> None:
        inference = infer(scene)
        scene.frame = b"not an image"

        assert capture(scene, inference).status_code == 400
        assert row_counts(database) == (0, 0)
        assert evidence_files(settings) == []

    def test_a_phone_on_the_wifi_cannot_save_observations(self, scene: Scene, session_app) -> None:
        inference = infer(scene)
        lan_client = TestClient(session_app, client=LAN_PEER)

        response = lan_client.post(
            "/api/observations",
            data={"inferenceId": inference["inferenceId"], "captureSessionId": scene.session_id, "observedAt": "x"},
            files={"frame": ("f.jpg", scene.frame, "image/jpeg")},
        )

        assert response.status_code == 403


class TestLocation:
    def test_a_telemetry_point_inside_the_window_gives_gps_with_its_accuracy(self, scene: Scene, database) -> None:
        add_telemetry(database, scene.session_id, -10, 8.4966, 4.5421, accuracy=12.5)

        observation = saved_observation(database, capture(scene, infer(scene)).json()["id"])

        assert observation["location_source"] == "gps"
        assert (observation["latitude"], observation["longitude"]) == (8.4966, 4.5421)
        assert observation["location_accuracy_m"] == 12.5

    def test_the_nearest_point_in_time_is_chosen(self, scene: Scene, database) -> None:
        add_telemetry(database, scene.session_id, -25, 1.0, 1.0)
        add_telemetry(database, scene.session_id, -4, 2.0, 2.0)
        add_telemetry(database, scene.session_id, 20, 3.0, 3.0)

        observation = saved_observation(database, capture(scene, infer(scene)).json()["id"])

        assert (observation["latitude"], observation["longitude"]) == (2.0, 2.0)

    def test_a_point_after_now_inside_the_window_counts(self, scene: Scene, database) -> None:
        add_telemetry(database, scene.session_id, GPS_WINDOW_SECONDS - 1, 5.0, 5.0)

        observation = saved_observation(database, capture(scene, infer(scene)).json()["id"])

        assert observation["location_source"] == "gps"

    def test_points_only_outside_the_window_give_none(self, scene: Scene, database) -> None:
        add_telemetry(database, scene.session_id, -(GPS_WINDOW_SECONDS + 1), 1.0, 1.0)
        add_telemetry(database, scene.session_id, GPS_WINDOW_SECONDS + 1, 2.0, 2.0)

        observation = saved_observation(database, capture(scene, infer(scene)).json()["id"])

        assert observation["location_source"] == "none"
        assert observation["latitude"] is None and observation["longitude"] is None
        assert observation["location_accuracy_m"] is None

    def test_a_point_of_another_session_is_ignored(
        self, scene: Scene, laptop: TestClient, phone: TestClient, database
    ) -> None:
        other = create_paired_session(laptop, phone)
        add_telemetry(database, other.session_id, -1, 9.0, 9.0)

        observation = saved_observation(database, capture(scene, infer(scene)).json()["id"])

        assert observation["location_source"] == "none"

    def test_manual_coordinates_without_gps_are_labelled_manual(self, scene: Scene, database) -> None:
        response = capture(scene, infer(scene), manualLat="8.5", manualLon="4.55")

        observation = saved_observation(database, response.json()["id"])
        assert observation["location_source"] == "manual"
        assert (observation["latitude"], observation["longitude"]) == (8.5, 4.55)
        assert observation["location_accuracy_m"] is None

    def test_gps_wins_over_manual_coordinates(self, scene: Scene, database) -> None:
        add_telemetry(database, scene.session_id, -2, 8.4966, 4.5421)

        response = capture(scene, infer(scene), manualLat="1.0", manualLon="1.0")

        observation = saved_observation(database, response.json()["id"])
        assert observation["location_source"] == "gps"
        assert observation["latitude"] == 8.4966

    def test_only_one_manual_coordinate_is_not_a_location(self, scene: Scene, database) -> None:
        response = capture(scene, infer(scene), manualLat="8.5")

        assert saved_observation(database, response.json()["id"])["location_source"] == "none"

    def test_manual_coordinates_outside_the_earth_are_refused(self, scene: Scene, database) -> None:
        response = capture(scene, infer(scene), manualLat="123", manualLon="4.55")

        assert response.status_code == 400
        assert row_counts(database) == (0, 0)


class TestEvidence:
    def test_the_stored_hash_matches_the_file_and_the_size_matches_the_image(
        self, scene: Scene, database, settings
    ) -> None:
        response = capture(scene, infer(scene))

        asset = database.execute(
            "SELECT * FROM evidence_assets WHERE id = ?", (saved_observation(database, response.json()["id"])["evidence_asset_id"],)
        ).fetchone()
        data = (settings.evidence_dir / asset["storage_path"]).read_bytes()
        assert asset["sha256"] == hashlib.sha256(data).hexdigest()
        assert (asset["width"], asset["height"]) == FRAME_SIZE
        assert asset["media_type"] == "image/jpeg"
        assert asset["storage_path"] == f"{asset['sha256']}.jpg"

    def test_a_frame_without_people_is_saved_exactly_as_it_was_sent(self, scene: Scene, settings) -> None:
        capture(scene, infer(scene))

        assert [path.read_bytes() for path in evidence_files(settings)] == [scene.frame]

    def test_the_same_image_twice_reuses_the_file_and_the_asset(self, scene: Scene, database, settings) -> None:
        first = capture(scene, infer(scene)).json()["id"]
        second = capture(scene, infer(scene)).json()["id"]

        assert len(evidence_files(settings)) == 1
        assert database.execute("SELECT COUNT(*) AS n FROM evidence_assets").fetchone()["n"] == 1
        assert saved_observation(database, first)["evidence_asset_id"] == saved_observation(database, second)["evidence_asset_id"]
        assert first != second

    def test_the_saved_frame_can_be_fetched_through_the_evidence_route(self, scene: Scene, database) -> None:
        detail = scene.laptop.get(f"/api/observations/{capture(scene, infer(scene)).json()['id']}").json()

        fetched = scene.laptop.get(detail["evidenceUrl"])

        assert fetched.status_code == 200
        assert fetched.content == scene.frame


class TestWhatIsSaved:
    def test_the_observation_comes_from_the_chosen_detection_and_needs_review(self, scene: Scene, database) -> None:
        inference = infer(scene)

        response = capture(scene, inference, note="near the school gate")

        assert response.status_code == 200
        assert response.json() == {"id": response.json()["id"], "reviewState": "needs_review"}
        observation = saved_observation(database, response.json()["id"])
        detection = inference["detections"][0]
        assert observation["detection_id"] == detection["detectionId"]
        assert observation["inference_id"] == inference["inferenceId"]
        assert observation["capture_session_id"] == scene.session_id
        assert observation["class_key"] == detection["classKey"] == observation["original_class_key"]
        assert observation["label"] == detection["label"]
        assert observation["review_state"] == "needs_review"
        assert observation["operator_note"] == "near the school gate"
        assert observation["observed_at"] == inference["frameTimestamp"]
        assert observation["is_synthetic"] == 0

    def test_without_a_detection_it_is_a_whole_frame_observation(self, scene: Scene, database) -> None:
        response = capture(scene, infer(scene), detection_index=None)

        observation = saved_observation(database, response.json()["id"])
        assert observation["class_key"] == "whole_frame" == observation["original_class_key"]
        assert observation["label"] == "Whole frame"
        assert observation["detection_id"] is None
        assert observation["review_state"] == "needs_review"

    def test_a_paired_phone_session_is_a_live_phone_observation(self, scene: Scene, database) -> None:
        response = capture(scene, infer(scene))

        assert saved_observation(database, response.json()["id"])["source_type"] == "live_phone"

    def test_a_prerecorded_session_is_a_prerecorded_clip_observation(self, scene: Scene, database) -> None:
        database.execute("UPDATE capture_sessions SET transport = 'prerecorded' WHERE id = ?", (scene.session_id,))
        database.commit()

        response = capture(scene, infer(scene))

        assert saved_observation(database, response.json()["id"])["source_type"] == "prerecorded_clip"

    def test_the_saved_observation_appears_in_the_list_and_the_detail(self, scene: Scene) -> None:
        observation_id = capture(scene, infer(scene)).json()["id"]

        listed = scene.laptop.get("/api/observations", params={"sessionId": scene.session_id}).json()
        detail = scene.laptop.get(f"/api/observations/{observation_id}").json()

        assert [item["id"] for item in listed] == [observation_id]
        assert detail["evidenceUrl"] and detail["reviewState"] == "needs_review"
        assert detail["inference"]["inferenceId"] and detail["detection"]["label"]


class TestPersonBlur:
    """CORE section 2 rule 9: person boxes are blurred before the evidence file is written and hashed."""

    @pytest.fixture
    def with_person(self, scene: Scene, fake_adapter) -> Scene:
        fake_adapter.detections = [raw("person", 0.78, PERSON_BOX), raw("pothole", 0.6, (0.7, 0.7, 0.2, 0.2))]
        return scene

    def saved_image(self, settings: Settings) -> Image.Image:
        (path,) = evidence_files(settings)
        return Image.open(path).convert("RGB")

    def region(self, box: tuple[float, float, float, float]) -> tuple[int, int, int, int]:
        x, y, width, height = box
        return (
            round(x * FRAME_SIZE[0]),
            round(y * FRAME_SIZE[1]),
            round((x + width) * FRAME_SIZE[0]),
            round((y + height) * FRAME_SIZE[1]),
        )

    def test_pixels_inside_a_person_box_are_blurred(self, with_person: Scene, settings) -> None:
        capture(with_person, infer(with_person), detection_index=1)

        original = Image.open(io.BytesIO(with_person.frame)).convert("RGB")
        saved = self.saved_image(settings)
        region = self.region(PERSON_BOX)
        difference = ImageChops.difference(original.crop(region), saved.crop(region))
        assert sum(ImageStat.Stat(difference).mean) / 3 > 20

    def test_pixels_outside_every_person_box_are_unchanged(self, with_person: Scene, settings) -> None:
        capture(with_person, infer(with_person), detection_index=1)

        original = Image.open(io.BytesIO(with_person.frame)).convert("RGB")
        saved = self.saved_image(settings)
        far_corner = (0, 0, 120, 120)  # well outside the padded person box
        vehicle_area = self.region((0.7, 0.7, 0.2, 0.2))
        for area in (far_corner, vehicle_area):
            difference = ImageChops.difference(original.crop(area), saved.crop(area))
            assert max(high for _, high in difference.getextrema()) <= OUTSIDE_BLUR_TOLERANCE

    def test_a_person_is_blurred_even_when_another_detection_was_the_one_saved(
        self, with_person: Scene, settings
    ) -> None:
        capture(with_person, infer(with_person), detection_index=None)  # whole frame

        original = Image.open(io.BytesIO(with_person.frame)).convert("RGB")
        region = self.region(PERSON_BOX)
        difference = ImageChops.difference(original.crop(region), self.saved_image(settings).crop(region))
        assert sum(ImageStat.Stat(difference).mean) / 3 > 20

    def test_the_stored_hash_is_of_the_blurred_file_not_of_the_frame_that_was_sent(
        self, with_person: Scene, database, settings
    ) -> None:
        response = capture(with_person, infer(with_person), detection_index=1)

        asset = database.execute(
            "SELECT sha256, width, height FROM evidence_assets WHERE id = ?",
            (saved_observation(database, response.json()["id"])["evidence_asset_id"],),
        ).fetchone()
        (path,) = evidence_files(settings)
        assert asset["sha256"] == hashlib.sha256(path.read_bytes()).hexdigest()
        assert asset["sha256"] != hashlib.sha256(with_person.frame).hexdigest()
        assert (asset["width"], asset["height"]) == FRAME_SIZE

    def test_the_unblurred_frame_is_never_written_to_disk(self, with_person: Scene, settings) -> None:
        capture(with_person, infer(with_person), detection_index=1)

        sent_hash = hashlib.sha256(with_person.frame).hexdigest()
        assert all(sent_hash not in path.name for path in evidence_files(settings))
        assert all(path.read_bytes() != with_person.frame for path in evidence_files(settings))

    def test_a_vehicle_is_not_blurred(self, scene: Scene, fake_adapter, settings) -> None:
        fake_adapter.detections = [raw("truck", 0.8, PERSON_BOX)]

        capture(scene, infer(scene))

        assert [path.read_bytes() for path in evidence_files(settings)] == [scene.frame]
