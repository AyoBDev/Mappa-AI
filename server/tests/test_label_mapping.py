"""Grounding DINO returns matched text spans, not prompt phrases. Block B maps them.

Rules: exact match first; else the prompt whose phrase contains the span or shares the most
words with it; ties go to the first prompt in pack order; empty spans are dropped; spans that
match nothing become classKey "unmapped" with the raw span as the label.
"""

import pytest
from fastapi.testclient import TestClient

from tests.fakes import FakeVisionAdapter
from tests.helpers import post_frame, raw


def only_detection(client: TestClient, fake_adapter: FakeVisionAdapter, span: str, pack: str = "government") -> dict:
    fake_adapter.detections = [raw(span)]
    detections = post_frame(client, pack=pack).json()["detections"]
    assert len(detections) == 1
    return detections[0]


@pytest.mark.parametrize(
    ("span", "class_key", "label"),
    [
        ("pothole", "road_surface_damage_candidate", "possible pothole"),
        ("cracked road", "road_surface_damage_candidate", "possible road crack"),
        ("street light", "streetlight_candidate", "streetlight candidate"),
        ("Pothole", "road_surface_damage_candidate", "possible pothole"),
        ("  traffic sign ", "traffic_sign_candidate", "traffic sign candidate"),
    ],
)
def test_exact_match_maps_to_its_prompt(client, fake_adapter, span, class_key, label) -> None:
    detection = only_detection(client, fake_adapter, span)
    assert (detection["classKey"], detection["label"]) == (class_key, label)


def test_exact_match_beats_a_longer_partial_match(client, fake_adapter) -> None:
    detection = only_detection(client, fake_adapter, "building", pack="insurance")
    assert detection["classKey"] == "building_candidate"
    assert detection["label"] == "building candidate"


@pytest.mark.parametrize(
    ("span", "class_key", "label"),
    [
        ("road", "road_surface_damage_candidate", "possible road crack"),
        ("water", "standing_water_candidate", "possible standing water"),
        ("light", "streetlight_candidate", "streetlight candidate"),
        ("drainage", "drainage_candidate", "drainage channel candidate"),
        ("sign", "traffic_sign_candidate", "traffic sign candidate"),
        ("cracked road surface", "road_surface_damage_candidate", "possible road crack"),
    ],
)
def test_partial_span_maps_to_the_prompt_it_came_from(client, fake_adapter, span, class_key, label) -> None:
    detection = only_detection(client, fake_adapter, span)
    assert (detection["classKey"], detection["label"]) == (class_key, label)


def test_span_that_is_part_of_a_word_maps_to_the_phrase_containing_it(client, fake_adapter) -> None:
    detection = only_detection(client, fake_adapter, "drain")
    assert detection["classKey"] == "drainage_candidate"


def test_very_short_span_does_not_match_by_substring(client, fake_adapter) -> None:
    detection = only_detection(client, fake_adapter, "a")
    assert detection["classKey"] == "unmapped"


def test_tie_between_prompts_prefers_the_first_in_pack_order(client, fake_adapter) -> None:
    # emergency pack order: ... blocked road (4th) ... damaged road (6th)
    detection = only_detection(client, fake_adapter, "road", pack="emergency")
    assert detection["classKey"] == "blocked_road_candidate"


def test_word_overlap_tie_prefers_the_first_in_pack_order(client, fake_adapter) -> None:
    # insurance: "building wall" shares one word with "building", "building entrance" and "damaged wall"
    detection = only_detection(client, fake_adapter, "building wall", pack="insurance")
    assert detection["classKey"] == "building_candidate"


def test_more_shared_words_beats_pack_order(client, fake_adapter) -> None:
    # "damaged wall" shares 2 words with the 6th prompt; "building" shares 0
    detection = only_detection(client, fake_adapter, "damaged wall near gate", pack="insurance")
    assert detection["classKey"] == "damaged_wall_candidate"


@pytest.mark.parametrize("span", ["", " ", "   ", "\t"])
def test_empty_or_whitespace_labels_are_dropped(client, fake_adapter, db, span) -> None:
    fake_adapter.detections = [raw(span)]
    body = post_frame(client).json()
    assert body["detections"] == []
    assert body["status"] == "empty"
    assert db.execute("SELECT COUNT(*) AS n FROM detections").fetchone()["n"] == 0


def test_empty_labels_are_dropped_but_valid_ones_kept(client, fake_adapter) -> None:
    fake_adapter.detections = [raw(""), raw("pothole", 0.7), raw("  ", 0.3), raw("water", 0.4)]
    body = post_frame(client).json()
    assert [d["score"] for d in body["detections"]] == [0.7, 0.4]
    assert body["status"] == "completed"


def test_span_matching_no_prompt_is_unmapped_with_raw_label(client, fake_adapter, db) -> None:
    detection = only_detection(client, fake_adapter, "banana")
    assert detection["classKey"] == "unmapped"
    assert detection["label"] == "banana"
    stored = db.execute("SELECT class_key, label FROM detections").fetchone()
    assert (stored["class_key"], stored["label"]) == ("unmapped", "banana")
