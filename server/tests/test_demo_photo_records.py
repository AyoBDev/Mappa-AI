"""Demo records built from photos in public/demo/photos, using the real model's stored output.

The photos are web images the founder chose for the demo. Each record is synthetic: the
detection is the model's real output on that photo, but the location is made up, so the
record says so. People and number-plate areas are blurred before the evidence is stored.
"""

import dataclasses
import json
import sqlite3
from pathlib import Path

import pytest
from PIL import Image

from app import demo_photos
from app.demo_photos import DemoPhoto, seed_photo_records
from app.demo_reset import reset_demo
from app.domain.views import load_packs
from app.seed import seed_demo_data
from app.vision.adapter import RawDetection
from scripts.analyse_demo_photos import analyse_photo
from tests.conftest import FIXED_NOW
from tests.fakes import FakeVisionAdapter

PHOTO_NAME = "puddle street.jpeg"
WATER = RawDetection(phrase="standing water", score=0.58, x=0.2, y=0.5, width=0.6, height=0.3)
PERSON = RawDetection(phrase="person", score=0.7, x=0.05, y=0.1, width=0.15, height=0.3)
CAR = RawDetection(phrase="car", score=0.6, x=0.7, y=0.05, width=0.25, height=0.3)

PUDDLE = DemoPhoto(
    id="D-101",
    file=PHOTO_NAME,
    pack_id="government",
    class_key="standing_water_candidate",
    review_state="confirmed",
    latitude_offset=0.001,
    longitude_offset=-0.001,
)


def write_noise_photo(path: Path, size: tuple[int, int] = (900, 600)) -> None:
    """A photo full of fine detail, so a blurred area is easy to tell from a sharp one."""
    Image.effect_noise(size, 80).convert("RGB").save(path, format="JPEG", quality=95)


def analyse_into_folder(photos: Path, record: DemoPhoto, detections: list[RawDetection]) -> dict:
    adapter = FakeVisionAdapter(detections=detections)
    entry = analyse_photo(adapter, photos / record.file, load_packs()[record.pack_id], max_side_px=640, now=FIXED_NOW)
    (photos / demo_photos.ANALYSIS_FILE_NAME).write_text(json.dumps({"records": {record.id: entry}}))
    return entry


@pytest.fixture
def photos(tmp_path: Path) -> Path:
    folder = tmp_path / "photos"
    folder.mkdir()
    write_noise_photo(folder / PHOTO_NAME)
    return folder


def observation(connection: sqlite3.Connection, record_id: str) -> sqlite3.Row:
    return connection.execute("SELECT * FROM observations WHERE id = ?", (record_id,)).fetchone()


def pixel_spread(image: Image.Image, box: tuple[float, float, float, float]) -> float:
    """Variance of the grey values inside a 0..1 box: low when blurred, high when sharp noise."""
    width, height = image.size
    left, top, right, bottom = box
    values = list(image.crop((int(left * width), int(top * height), int(right * width), int(bottom * height))).getdata())
    mean = sum(values) / len(values)
    return sum((value - mean) ** 2 for value in values) / len(values)


# The analysis step (run once, with the real model, by scripts/analyse_demo_photos.py)


def test_analysis_records_what_the_model_returned_on_the_analysed_frame(photos: Path) -> None:
    adapter = FakeVisionAdapter(detections=[WATER, PERSON])
    entry = analyse_photo(adapter, photos / PHOTO_NAME, load_packs()["government"], max_side_px=640, now=FIXED_NOW)

    (frame_size, prompts), = adapter.calls
    assert max(frame_size) == 640
    phrases = [prompt.phrase for prompt in prompts]
    assert "standing water" in phrases and "person" in phrases
    assert entry["file"] == PHOTO_NAME
    assert entry["photoSha256"] == demo_photos.photo_sha256(photos / PHOTO_NAME)
    assert (entry["packId"], entry["model"]["name"], entry["frameMaxSidePx"]) == ("government", "fake-detector", 640)
    # Best score first, mapped to the pack's labels exactly as the live app maps them.
    assert [(d["classKey"], d["label"]) for d in entry["detections"]] == [
        ("person_present", "person"),
        ("standing_water_candidate", "possible standing water"),
    ]


# Seeding records from the stored analysis


def test_a_photo_record_is_synthetic_and_linked_to_the_model_detection(connection, evidence_dir: Path, photos: Path) -> None:
    entry = analyse_into_folder(photos, PUDDLE, [WATER, PERSON])
    assert seed_photo_records(connection, evidence_dir, FIXED_NOW, photos, [PUDDLE]) == 1

    row = observation(connection, "D-101")
    assert (row["is_synthetic"], row["source_type"]) == (1, "synthetic_demo")
    assert (row["class_key"], row["label"], row["review_state"]) == ("standing_water_candidate", "possible standing water", "confirmed")
    assert "web photo" in row["operator_note"] and "location is synthetic" in row["operator_note"]

    detection = connection.execute("SELECT * FROM detections WHERE id = ?", (row["detection_id"],)).fetchone()
    water = next(d for d in entry["detections"] if d["classKey"] == "standing_water_candidate")
    assert json.loads(detection["bbox"]) == water["bbox"]
    assert detection["inference_id"] == row["inference_id"]

    inference = connection.execute("SELECT * FROM vision_inferences WHERE id = ?", (row["inference_id"],)).fetchone()
    assert (inference["model_name"], inference["prompt_set_id"], inference["status"]) == ("fake-detector", "government", "completed")
    session = connection.execute("SELECT * FROM capture_sessions WHERE id = ?", (row["capture_session_id"],)).fetchone()
    assert session["is_demo"] == 1

    history = connection.execute("SELECT action FROM review_actions WHERE observation_id = 'D-101'").fetchall()
    assert [h["action"] for h in history] == ["confirm"]


def test_the_evidence_is_the_analysed_frame_so_the_box_lines_up(connection, evidence_dir: Path, photos: Path) -> None:
    analyse_into_folder(photos, PUDDLE, [WATER])
    seed_photo_records(connection, evidence_dir, FIXED_NOW, photos, [PUDDLE])
    evidence = connection.execute(
        "SELECT e.* FROM evidence_assets e JOIN observations o ON o.evidence_asset_id = e.id WHERE o.id = 'D-101'"
    ).fetchone()
    with Image.open(evidence_dir / evidence["storage_path"]) as stored:
        assert stored.size == (640, 427)
    assert (evidence["width"], evidence["height"]) == (640, 427)


def test_people_and_number_plate_areas_are_blurred_and_the_rest_stays_sharp(connection, evidence_dir: Path, photos: Path) -> None:
    analyse_into_folder(photos, PUDDLE, [WATER, PERSON, CAR])
    seed_photo_records(connection, evidence_dir, FIXED_NOW, photos, [PUDDLE])
    path = connection.execute(
        "SELECT e.storage_path FROM evidence_assets e JOIN observations o ON o.evidence_asset_id = e.id WHERE o.id = 'D-101'"
    ).fetchone()["storage_path"]
    stored = Image.open(evidence_dir / path).convert("L")

    sharp = pixel_spread(stored, (0.4, 0.82, 0.6, 0.95))
    person = pixel_spread(stored, (0.07, 0.15, 0.18, 0.35))
    plate_band = pixel_spread(stored, (0.72, 0.24, 0.93, 0.33))
    assert person < sharp / 4
    assert plate_band < sharp / 4


def test_regions_listed_in_the_manifest_are_blurred_too(connection, evidence_dir: Path, photos: Path) -> None:
    # For people or plates the model missed, found by looking at the stored evidence.
    record = dataclasses.replace(PUDDLE, extra_privacy_blur=((0.75, 0.6, 0.95, 0.8),))
    analyse_into_folder(photos, record, [WATER])
    seed_photo_records(connection, evidence_dir, FIXED_NOW, photos, [record])
    path = connection.execute(
        "SELECT e.storage_path FROM evidence_assets e JOIN observations o ON o.evidence_asset_id = e.id WHERE o.id = 'D-101'"
    ).fetchone()["storage_path"]
    stored = Image.open(evidence_dir / path).convert("L")
    assert pixel_spread(stored, (0.77, 0.62, 0.93, 0.78)) < pixel_spread(stored, (0.05, 0.05, 0.2, 0.2)) / 4


def test_a_photo_without_analysis_is_never_used(connection, evidence_dir: Path, photos: Path) -> None:
    assert seed_photo_records(connection, evidence_dir, FIXED_NOW, photos, [PUDDLE]) == 0
    assert observation(connection, "D-101") is None


def test_a_photo_changed_after_analysis_is_never_used(connection, evidence_dir: Path, photos: Path) -> None:
    # Old boxes on a new picture would blur the wrong places and point at the wrong thing.
    analyse_into_folder(photos, PUDDLE, [WATER, PERSON])
    write_noise_photo(photos / PHOTO_NAME, (800, 800))
    assert seed_photo_records(connection, evidence_dir, FIXED_NOW, photos, [PUDDLE]) == 0


def test_a_photo_where_the_model_did_not_find_the_chosen_class_is_never_used(connection, evidence_dir: Path, photos: Path) -> None:
    analyse_into_folder(photos, PUDDLE, [PERSON])
    assert seed_photo_records(connection, evidence_dir, FIXED_NOW, photos, [PUDDLE]) == 0


def test_seeding_twice_keeps_one_record_one_inference_and_one_set_of_detections(connection, evidence_dir: Path, photos: Path) -> None:
    analyse_into_folder(photos, PUDDLE, [WATER, PERSON])
    seed_photo_records(connection, evidence_dir, FIXED_NOW, photos, [PUDDLE])
    seed_photo_records(connection, evidence_dir, FIXED_NOW, photos, [PUDDLE])
    counts = [connection.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] for table in ("observations", "vision_inferences", "detections")]
    assert counts == [1, 1, 2]


# How the photo records fit the existing seed and demo reset


@pytest.fixture
def puddle_manifest(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(demo_photos, "load_manifest", lambda: [PUDDLE])


def test_photo_records_replace_the_placeholder_records(connection, evidence_dir: Path, photos: Path, puddle_manifest) -> None:
    analyse_into_folder(photos, PUDDLE, [WATER])
    seed_demo_data(connection, evidence_dir, FIXED_NOW, photos_dir=photos)
    ids = [row["id"] for row in connection.execute("SELECT id FROM observations ORDER BY id")]
    assert ids == ["D-101"]


def test_the_placeholder_records_stay_when_no_photo_record_can_be_made(connection, evidence_dir: Path, photos: Path, puddle_manifest) -> None:
    seed_demo_data(connection, evidence_dir, FIXED_NOW, photos_dir=photos)
    ids = [row["id"] for row in connection.execute("SELECT id FROM observations ORDER BY id")]
    assert ids == ["D-001", "D-002", "D-003", "D-004", "D-005"]


def test_demo_reset_rebuilds_the_photo_records_without_duplicates(connection, evidence_dir: Path, photos: Path, puddle_manifest) -> None:
    analyse_into_folder(photos, PUDDLE, [WATER, PERSON])
    seed_demo_data(connection, evidence_dir, FIXED_NOW, photos_dir=photos)
    reset_demo(connection, evidence_dir, FIXED_NOW, include_live_captures=False, photos_dir=photos)
    reset_demo(connection, evidence_dir, FIXED_NOW, include_live_captures=True, photos_dir=photos)
    counts = [connection.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] for table in ("observations", "vision_inferences", "detections", "capture_sessions")]
    assert counts == [1, 1, 2, 1]
    assert len(list(evidence_dir.iterdir())) == 1


def test_the_committed_manifest_only_names_real_pack_classes() -> None:
    packs = load_packs()
    manifest = demo_photos.load_manifest()
    assert manifest, "the demo needs at least one photo record"
    assert len({record.id for record in manifest}) == len(manifest)
    for record in manifest:
        pack_classes = {prompt.class_key for prompt in packs[record.pack_id].prompts}
        assert record.class_key in pack_classes, record
        assert record.review_state in {"needs_review", "confirmed"}
