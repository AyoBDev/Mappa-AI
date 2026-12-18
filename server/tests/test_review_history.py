import sqlite3

import pytest
from fastapi.testclient import TestClient

from tests.conftest import insert_observation
from tests.test_review import ORIGINAL, history, review, state_of


@pytest.fixture
def observation_id(client: TestClient, db: sqlite3.Connection) -> str:
    insert_observation(db, "R-001", ORIGINAL, "possible pothole")
    return "R-001"


def test_every_action_appends_exactly_one_history_row_with_previous_and_new(client, db, observation_id) -> None:
    review(client, observation_id, action="request_more_info", note="Need a second angle")
    review(client, observation_id, action="correct", newClassKey="drainage_candidate", note="It is a drain")
    review(client, observation_id, action="confirm")
    rows = history(db, observation_id)
    assert [r["action"] for r in rows] == ["request_more_info", "correct", "confirm"]
    first, second, third = rows
    assert (first["previous_state"], first["new_state"]) == ("needs_review", "more_info_requested")
    assert (first["previous_class_key"], first["new_class_key"]) == (ORIGINAL, ORIGINAL)
    assert first["note"] == "Need a second angle"
    assert (second["previous_state"], second["new_state"]) == ("more_info_requested", "corrected")
    assert (second["previous_class_key"], second["new_class_key"]) == (ORIGINAL, "drainage_candidate")
    assert second["note"] == "It is a drain"
    assert (third["previous_state"], third["new_state"]) == ("corrected", "confirmed")
    assert (third["previous_class_key"], third["new_class_key"]) == ("drainage_candidate", "drainage_candidate")
    assert all(r["reviewer"] == "demo-reviewer" for r in rows)


def test_one_action_adds_one_row_not_more(client, db, observation_id) -> None:
    review(client, observation_id, action="confirm")
    assert len(history(db, observation_id)) == 1


def test_unknown_action_is_422(client, observation_id) -> None:
    assert review(client, observation_id, action="approve").status_code == 422


def test_unknown_observation_is_404(client) -> None:
    response = review(client, "NOPE", action="confirm")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_review_history_is_returned_on_the_detail_route(client, observation_id) -> None:
    review(client, observation_id, action="dismiss", note="Not a pothole")
    detail = client.get(f"/api/observations/{observation_id}").json()
    assert [h["action"] for h in detail["reviewHistory"]] == ["dismiss"]
    assert detail["reviewHistory"][0]["previousState"] == "needs_review"
    assert detail["reviewHistory"][0]["newState"] == "dismissed"
    assert detail["reviewHistory"][0]["note"] == "Not a pothole"


def test_non_loopback_client_cannot_review(app, db, observation_id) -> None:
    with TestClient(app, client=("172.20.10.3", 50000)) as lan_client:
        response = review(lan_client, observation_id, action="confirm")
    assert response.status_code == 403
    assert state_of(db, observation_id)["review_state"] == "needs_review"
