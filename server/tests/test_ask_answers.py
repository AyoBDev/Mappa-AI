"""What the Ask Mappa answers say: counts, synthetic labelling, cited ids."""

from tests.conftest import insert_observation
from tests.test_ask import ask


def test_synthetic_records_are_counted_and_named_as_synthetic(seeded_client, seeded_db) -> None:
    insert_observation(seeded_db, "L-001", "streetlight_candidate", "streetlight candidate")
    body = ask(seeded_client, "Which need review?").json()
    assert "5 observations need review" in body["answer"]
    assert "4 of these are synthetic demo records" in body["answer"]
    assert set(body["observationIds"]) == {"L-001", "D-001", "D-002", "D-004", "D-005"}


def test_needs_review_with_none_waiting(seeded_client, seeded_db) -> None:
    seeded_db.execute("UPDATE observations SET review_state = 'confirmed'")
    seeded_db.commit()
    body = ask(seeded_client, "Which need review?").json()
    assert "no observations need review" in body["answer"].lower()
    assert body["observationIds"] == []


def test_session_summary_counts_live_records_and_reports_synthetic_separately(seeded_client, seeded_db) -> None:
    insert_observation(seeded_db, "L-001", "streetlight_candidate", "streetlight candidate")
    insert_observation(seeded_db, "L-002", "streetlight_candidate", "streetlight candidate", review_state="confirmed")
    body = ask(seeded_client, "What has been observed?").json()
    assert "2 observations" in body["answer"]
    assert "2 streetlight candidate" in body["answer"]
    assert "1 needs review" in body["answer"]
    assert "1 confirmed" in body["answer"]
    assert "5 synthetic demo records" in body["answer"]
    assert set(body["observationIds"]) == {"L-001", "L-002"}


def test_session_summary_with_no_live_records_says_so(seeded_client) -> None:
    body = ask(seeded_client, "What has been observed?").json()
    assert "no live observations" in body["answer"].lower()
    assert "5 synthetic demo records" in body["answer"]
    assert body["observationIds"] == []


def test_session_summary_is_limited_to_the_session(seeded_client, seeded_db) -> None:
    insert_observation(seeded_db, "S1-001", "drainage_candidate", "drainage channel candidate", capture_session_id="S1")
    insert_observation(seeded_db, "S2-001", "drainage_candidate", "drainage channel candidate", capture_session_id="S2")
    body = ask(seeded_client, "What has been observed?", sessionId="S1").json()
    assert body["observationIds"] == ["S1-001"]
    assert "synthetic" not in body["answer"].lower()


def test_by_category_groups_by_class_family_and_cites_ids(seeded_client) -> None:
    body = ask(seeded_client, "Group by category").json()
    assert "road surface damage" in body["answer"].lower()
    assert "D-001" in body["answer"]
    assert "5 of these are synthetic demo records" in body["answer"]
    assert set(body["observationIds"]) == {"D-001", "D-002", "D-003", "D-004", "D-005"}


def test_insurer_answer_cites_the_selected_observation(seeded_client) -> None:
    body = ask(seeded_client, "What would an insurer need?", selectedObservationId="D-005").json()
    assert body["observationIds"] == ["D-005"]
    assert "D-005" in body["answer"]
    assert "cannot" in body["answer"].lower()


def test_insurer_answer_ignores_a_selected_id_that_does_not_exist(seeded_client) -> None:
    body = ask(seeded_client, "What would an insurer need?", selectedObservationId="NOPE").json()
    assert body["observationIds"] == []
    assert "NOPE" not in body["answer"]


def test_cited_inference_ids_come_from_the_cited_observations(seeded_client, seeded_db) -> None:
    seeded_db.execute(
        "INSERT INTO vision_inferences (id, frame_timestamp, status) VALUES ('INF-1', 't', 'completed')"
    )
    insert_observation(seeded_db, "L-001", "streetlight_candidate", "streetlight candidate")
    seeded_db.execute("UPDATE observations SET inference_id = 'INF-1' WHERE id = 'L-001'")
    seeded_db.commit()
    body = ask(seeded_client, "What has been observed?").json()
    assert body["inferenceIds"] == ["INF-1"]
