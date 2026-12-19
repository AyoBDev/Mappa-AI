import sqlite3

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from tests.conftest import insert_observation

CONFIRM = "RESET DEMO"
SEED_IDS = ["D-001", "D-002", "D-003", "D-004", "D-005"]


def reset(client: TestClient, **body):
    return client.post("/api/demo/reset", json=body)


def observation_ids(db: sqlite3.Connection) -> list[str]:
    return [row["id"] for row in db.execute("SELECT id FROM observations ORDER BY id")]


def add_live_observation_with_evidence(db: sqlite3.Connection, settings: Settings) -> None:
    insert_observation(db, "L-001", "streetlight_candidate", "streetlight candidate")
    db.execute("INSERT INTO evidence_assets (id, storage_path, sha256) VALUES ('EV-L', 'L-001.jpg', 'h')")
    db.execute("UPDATE observations SET evidence_asset_id = 'EV-L' WHERE id = 'L-001'")
    db.execute("INSERT INTO review_actions (id, observation_id, action) VALUES ('RA-L', 'L-001', 'confirm')")
    db.commit()
    (settings.evidence_dir / "L-001.jpg").write_bytes(b"jpeg")


def test_missing_confirm_is_400(seeded_client: TestClient, seeded_db) -> None:
    response = reset(seeded_client)
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "confirmation_required"
    assert observation_ids(seeded_db) == SEED_IDS


def test_request_without_a_body_is_400(seeded_client: TestClient) -> None:
    assert seeded_client.post("/api/demo/reset").status_code == 400


@pytest.mark.parametrize("phrase", ["reset demo", "RESET", "yes", ""])
def test_wrong_phrase_is_400_and_changes_nothing(seeded_client, seeded_db, phrase) -> None:
    seeded_db.execute("UPDATE observations SET review_state = 'dismissed' WHERE id = 'D-001'")
    seeded_db.commit()
    assert reset(seeded_client, confirm=phrase).status_code == 400
    assert seeded_db.execute("SELECT review_state FROM observations WHERE id = 'D-001'").fetchone()[0] == "dismissed"


def test_reset_recreates_the_synthetic_rows_in_their_original_state(seeded_client, seeded_db) -> None:
    seeded_db.execute("UPDATE observations SET review_state = 'dismissed', class_key = 'x' WHERE id = 'D-001'")
    seeded_db.execute("INSERT INTO review_actions (id, observation_id, action) VALUES ('RA-1', 'D-001', 'dismiss')")
    seeded_db.commit()
    response = reset(seeded_client, confirm=CONFIRM)
    assert response.status_code == 200
    assert observation_ids(seeded_db) == SEED_IDS
    row = seeded_db.execute("SELECT * FROM observations WHERE id = 'D-001'").fetchone()
    assert row["review_state"] == "needs_review"
    assert row["class_key"] == row["original_class_key"] == "road_surface_damage_candidate"
    assert seeded_db.execute("SELECT COUNT(*) FROM review_actions WHERE id = 'RA-1'").fetchone()[0] == 0
    confirmed = seeded_db.execute("SELECT COUNT(*) FROM review_actions WHERE observation_id = 'D-003'").fetchone()[0]
    assert confirmed == 1


def test_reset_rewrites_the_placeholder_evidence_files(seeded_client, settings: Settings) -> None:
    (settings.evidence_dir / "D-001.jpg").unlink()
    reset(seeded_client, confirm=CONFIRM)
    assert (settings.evidence_dir / "D-001.jpg").is_file()


def test_live_observation_survives_a_plain_reset(seeded_client, seeded_db, settings: Settings) -> None:
    add_live_observation_with_evidence(seeded_db, settings)
    reset(seeded_client, confirm=CONFIRM)
    assert "L-001" in observation_ids(seeded_db)
    assert (settings.evidence_dir / "L-001.jpg").exists()
    assert seeded_db.execute("SELECT COUNT(*) FROM evidence_assets WHERE id = 'EV-L'").fetchone()[0] == 1


def test_include_live_captures_removes_the_live_observation_and_its_evidence(
    seeded_client, seeded_db, settings: Settings
) -> None:
    add_live_observation_with_evidence(seeded_db, settings)
    response = reset(seeded_client, confirm=CONFIRM, includeLiveCaptures=True)
    assert response.status_code == 200
    assert observation_ids(seeded_db) == SEED_IDS
    assert not (settings.evidence_dir / "L-001.jpg").exists()
    assert seeded_db.execute("SELECT COUNT(*) FROM review_actions WHERE id = 'RA-L'").fetchone()[0] == 0
    assert seeded_db.execute("SELECT COUNT(*) FROM evidence_assets WHERE id = 'EV-L'").fetchone()[0] == 0
