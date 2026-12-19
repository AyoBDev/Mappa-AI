import sqlite3
from pathlib import Path

from app.seed import seed_demo_data
from tests.conftest import FIXED_NOW

EXPECTED_IDS = ["D-001", "D-002", "D-003", "D-004", "D-005"]


def all_observations(connection: sqlite3.Connection) -> list[sqlite3.Row]:
    return connection.execute("SELECT * FROM observations ORDER BY id").fetchall()


def test_seed_creates_five_synthetic_records(connection, evidence_dir: Path) -> None:
    seed_demo_data(connection, evidence_dir, FIXED_NOW)
    rows = all_observations(connection)
    assert [row["id"] for row in rows] == EXPECTED_IDS
    assert all(row["is_synthetic"] == 1 for row in rows)
    assert all(row["source_type"] == "synthetic_demo" for row in rows)


def test_seed_review_states(connection, evidence_dir: Path) -> None:
    seed_demo_data(connection, evidence_dir, FIXED_NOW)
    states = {row["id"]: row["review_state"] for row in all_observations(connection)}
    assert states["D-003"] == "confirmed"
    assert all(state == "needs_review" for key, state in states.items() if key != "D-003")


def test_seed_labels_coordinates_as_synthetic(connection, evidence_dir: Path) -> None:
    seed_demo_data(connection, evidence_dir, FIXED_NOW)
    for row in all_observations(connection):
        assert "synthetic" in row["operator_note"].lower()
        assert row["location_source"] == "manual"
        assert row["original_class_key"] == row["class_key"]


def test_seed_writes_placeholder_evidence_for_each_record(connection, evidence_dir: Path) -> None:
    seed_demo_data(connection, evidence_dir, FIXED_NOW)
    rows = connection.execute(
        "SELECT e.storage_path, e.media_type FROM observations o "
        "JOIN evidence_assets e ON e.id = o.evidence_asset_id"
    ).fetchall()
    assert len(rows) == 5
    for row in rows:
        assert row["media_type"] == "image/jpeg"
        assert (evidence_dir / row["storage_path"]).is_file()


def test_seed_confirmed_record_has_review_history(connection, evidence_dir: Path) -> None:
    seed_demo_data(connection, evidence_dir, FIXED_NOW)
    history = connection.execute(
        "SELECT action, previous_state, new_state FROM review_actions WHERE observation_id = 'D-003'"
    ).fetchall()
    assert [(r["action"], r["previous_state"], r["new_state"]) for r in history] == [
        ("confirm", "needs_review", "confirmed")
    ]


def test_seed_is_idempotent(connection, evidence_dir: Path) -> None:
    seed_demo_data(connection, evidence_dir, FIXED_NOW)
    seed_demo_data(connection, evidence_dir, FIXED_NOW)
    assert len(all_observations(connection)) == 5


def test_seed_includes_a_road_excavation_record_for_the_road_works_story(connection, evidence_dir: Path) -> None:
    seed_demo_data(connection, evidence_dir, FIXED_NOW)
    row = connection.execute("SELECT class_key, label FROM observations WHERE id = 'D-003'").fetchone()
    assert (row["class_key"], row["label"]) == ("road_excavation_candidate", "possible road excavation")


def _write_photo(path: Path, size: tuple[int, int], colour: tuple[int, int, int]) -> None:
    from PIL import Image

    Image.new("RGB", size, colour).save(path, format="JPEG")


def test_seed_uses_a_photo_from_the_photos_folder_when_one_exists(connection, evidence_dir: Path, tmp_path: Path) -> None:
    from PIL import Image

    photos = tmp_path / "photos"
    photos.mkdir()
    _write_photo(photos / "D-001-pothole.jpg", (800, 600), (120, 120, 120))
    seed_demo_data(connection, evidence_dir, FIXED_NOW, photos_dir=photos)
    row = connection.execute(
        "SELECT e.storage_path, e.width, e.height FROM observations o JOIN evidence_assets e ON e.id = o.evidence_asset_id "
        "WHERE o.id = 'D-001'"
    ).fetchone()
    with Image.open(evidence_dir / row["storage_path"]) as stored:
        assert stored.size == (800, 600)
    assert (row["width"], row["height"]) == (800, 600)


def test_seed_shrinks_a_very_large_photo(connection, evidence_dir: Path, tmp_path: Path) -> None:
    from PIL import Image

    photos = tmp_path / "photos"
    photos.mkdir()
    _write_photo(photos / "D-001-pothole.jpg", (4000, 3000), (90, 90, 90))
    seed_demo_data(connection, evidence_dir, FIXED_NOW, photos_dir=photos)
    row = connection.execute(
        "SELECT e.storage_path FROM observations o JOIN evidence_assets e ON e.id = o.evidence_asset_id WHERE o.id = 'D-001'"
    ).fetchone()
    with Image.open(evidence_dir / row["storage_path"]) as stored:
        assert max(stored.size) == 1280


def test_seed_falls_back_to_the_placeholder_when_there_is_no_photo(connection, evidence_dir: Path, tmp_path: Path) -> None:
    from PIL import Image

    photos = tmp_path / "empty"
    photos.mkdir()
    seed_demo_data(connection, evidence_dir, FIXED_NOW, photos_dir=photos)
    row = connection.execute(
        "SELECT e.storage_path FROM observations o JOIN evidence_assets e ON e.id = o.evidence_asset_id WHERE o.id = 'D-004'"
    ).fetchone()
    with Image.open(evidence_dir / row["storage_path"]) as stored:
        assert stored.size == (640, 360)


def test_seed_blurs_the_people_regions_of_the_excavation_photo(connection, evidence_dir: Path, tmp_path: Path) -> None:
    from PIL import Image

    from app.seed import PRIVACY_BLUR_REGIONS

    photos = tmp_path / "photos"
    photos.mkdir()
    noise = Image.effect_noise((1000, 700), 80).convert("RGB")
    noise.save(photos / "D-003-drain.jpg", format="JPEG", quality=95)
    seed_demo_data(connection, evidence_dir, FIXED_NOW, photos_dir=photos)
    row = connection.execute(
        "SELECT e.storage_path FROM observations o JOIN evidence_assets e ON e.id = o.evidence_asset_id WHERE o.id = 'D-003'"
    ).fetchone()
    stored = Image.open(evidence_dir / row["storage_path"]).convert("L")

    def spread(box: tuple[float, float, float, float]) -> float:
        width, height = stored.size
        left, top, right, bottom = box
        region = stored.crop((int(left * width), int(top * height), int(right * width), int(bottom * height)))
        values = list(region.getdata())
        mean = sum(values) / len(values)
        return sum((value - mean) ** 2 for value in values) / len(values)

    blurred = spread(PRIVACY_BLUR_REGIONS["D-003"][0])
    untouched = spread((0.4, 0.8, 0.6, 0.95))
    assert blurred < untouched / 4
