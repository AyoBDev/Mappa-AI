"""Ask Mappa on people and vehicles: presence only, never counts of people or who they are."""

import re

from tests.conftest import insert_observation
from tests.test_ask import ask

PRESENCE_PHRASE = "detected as present"
# "plates" may appear: the answer states that Mappa does not read them.
FORBIDDEN_WORDS = ("affected", "injured", "victims", "identified")


def test_people_and_vehicles_are_their_own_category_with_cited_ids(seeded_client, seeded_db) -> None:
    insert_observation(seeded_db, "L-010", "person_present", "person")
    insert_observation(seeded_db, "L-011", "vehicle_truck", "truck")

    body = ask(seeded_client, "Were any people or vehicles detected?").json()

    assert body["intent"] == "by_category"
    assert "people and vehicles" in body["answer"].lower()
    assert PRESENCE_PHRASE in body["answer"].lower()
    assert {"L-010", "L-011"} <= set(body["observationIds"])


def test_all_vehicle_types_fall_under_people_and_vehicles(seeded_client, seeded_db) -> None:
    for number, class_key in enumerate(
        ["vehicle_car", "vehicle_truck", "vehicle_bus", "vehicle_motorcycle", "vehicle_tricycle", "person_present"]
    ):
        insert_observation(seeded_db, f"L-02{number}", class_key, class_key)

    answer = ask(seeded_client, "Group by category").json()["answer"].lower()

    assert "people and vehicles (6:" in answer


def test_the_answer_says_presence_only_and_never_counts_or_identifies_people(seeded_client, seeded_db) -> None:
    insert_observation(seeded_db, "L-010", "person_present", "person")
    insert_observation(seeded_db, "L-012", "person_present", "person")

    answer = ask(seeded_client, "Were any people detected?").json()["answer"].lower()

    assert "presence only" in answer
    for word in FORBIDDEN_WORDS:
        assert word not in answer
    assert not re.search(r"\d+\s+(people|persons|pedestrians)", answer)


def test_with_nothing_recorded_it_says_so_without_calling_anything_safe(seeded_client) -> None:
    answer = ask(seeded_client, "Are there cars on the road?").json()["answer"].lower()

    assert "none detected as present" in answer
    assert "safe" not in answer


def test_a_people_question_is_scoped_to_the_session(seeded_client, seeded_db) -> None:
    insert_observation(seeded_db, "S1-001", "person_present", "person", capture_session_id="S1")
    insert_observation(seeded_db, "S2-001", "vehicle_car", "car", capture_session_id="S2")

    body = ask(seeded_client, "Were any people or vehicles detected?", sessionId="S1").json()

    assert body["observationIds"] == ["S1-001"]
