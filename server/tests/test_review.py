import sqlite3

import pytest
from fastapi.testclient import TestClient

from tests.conftest import insert_observation

ORIGINAL = "road_surface_damage_candidate"


@pytest.fixture
def observation_id(client: TestClient, db: sqlite3.Connection) -> str:
    insert_observation(db, "R-001", ORIGINAL, "possible pothole")
    return "R-001"


def review(client: TestClient, observation_id: str, **body):
    return client.post(f"/api/observations/{observation_id}/review", json=body)


def history(db: sqlite3.Connection, observation_id: str) -> list[sqlite3.Row]:
    return db.execute(
        "SELECT * FROM review_actions WHERE observation_id = ? ORDER BY created_at, rowid", (observation_id,)
    ).fetchall()


def state_of(db: sqlite3.Connection, observation_id: str) -> sqlite3.Row:
    return db.execute("SELECT * FROM observations WHERE id = ?", (observation_id,)).fetchone()


@pytest.mark.parametrize(
    ("action", "new_state"),
    [
        ("confirm", "confirmed"),
        ("dismiss", "dismissed"),
        ("request_more_info", "more_info_requested"),
    ],
)
def test_simple_actions_set_the_expected_state(client, db, observation_id, action, new_state) -> None:
    response = review(client, observation_id, action=action)
    assert response.status_code == 200
    assert response.json()["reviewState"] == new_state
    assert state_of(db, observation_id)["review_state"] == new_state


def test_correct_requires_new_class_key(client, db, observation_id) -> None:
    response = review(client, observation_id, action="correct")
    assert response.status_code == 422
    assert state_of(db, observation_id)["review_state"] == "needs_review"
    assert history(db, observation_id) == []


def test_correct_with_blank_new_class_key_is_422(client, observation_id) -> None:
    assert review(client, observation_id, action="correct", newClassKey="  ").status_code == 422


def test_correct_updates_class_and_label_but_never_the_original(client, db, observation_id) -> None:
    response = review(client, observation_id, action="correct", newClassKey="drainage_candidate")
    assert response.status_code == 200
    row = state_of(db, observation_id)
    assert row["review_state"] == "corrected"
    assert row["class_key"] == "drainage_candidate"
    assert row["label"] == "drainage channel candidate"
    assert row["original_class_key"] == ORIGINAL


def test_correct_to_a_class_outside_the_packs_uses_the_key_as_label(client, db, observation_id) -> None:
    review(client, observation_id, action="correct", newClassKey="manhole_cover_candidate")
    row = state_of(db, observation_id)
    assert row["class_key"] == "manhole_cover_candidate"
    assert row["label"] == "manhole cover candidate"
    assert row["original_class_key"] == ORIGINAL


def test_second_correction_still_keeps_the_original(client, db, observation_id) -> None:
    review(client, observation_id, action="correct", newClassKey="drainage_candidate")
    review(client, observation_id, action="correct", newClassKey="streetlight_candidate")
    assert state_of(db, observation_id)["original_class_key"] == ORIGINAL


@pytest.mark.parametrize("action", ["confirm", "dismiss", "request_more_info"])
def test_non_correct_actions_leave_the_class_alone(client, db, observation_id, action) -> None:
    review(client, observation_id, action=action)
    row = state_of(db, observation_id)
    assert row["class_key"] == ORIGINAL
    assert row["label"] == "possible pothole"
