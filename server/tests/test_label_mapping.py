"""Grounding DINO returns matched text spans, not prompt phrases. Block B maps them.

Rules: a span maps to a prompt only when it equals the prompt phrase or contains one of the
prompt's matchTerms (case-insensitive substring). An exact phrase match wins; otherwise the first
matching prompt in pack order wins. Empty spans are dropped. Anything else is classKey
"unmapped" with the label "<raw span> (unclassified)": never upgraded to a damage class.
"""

import pytest
from fastapi.testclient import TestClient

from tests.fakes import FakeVisionAdapter
from tests.helpers import post_frame, raw

PACKS = ("government", "insurance", "telecom", "emergency")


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
        ("standing water", "standing_water_candidate", "possible standing water"),
    ],
)
def test_exact_match_maps_to_its_prompt(client, fake_adapter, span, class_key, label) -> None:
    detection = only_detection(client, fake_adapter, span)
    assert (detection["classKey"], detection["label"]) == (class_key, label)


def test_exact_match_beats_an_earlier_match_term_hit(client, fake_adapter) -> None:
    # insurance: "building entrance" contains "building" (1st prompt) but equals the 2nd phrase
    detection = only_detection(client, fake_adapter, "building entrance", pack="insurance")
    assert detection["classKey"] == "building_entrance_candidate"


def test_telecom_excavation_spans_map_to_the_road_excavation_prompt(client, fake_adapter) -> None:
    for span in ("road excavation", "open trench", "excavation site"):
        detection = only_detection(client, fake_adapter, span, pack="telecom")
        assert (detection["classKey"], detection["label"]) == ("road_excavation_candidate", "possible road excavation")


@pytest.mark.parametrize(
    ("span", "class_key", "label"),
    [
        ("crack", "road_surface_damage_candidate", "possible road crack"),
        ("cracked road surface", "road_surface_damage_candidate", "possible road crack"),
        ("puddle", "standing_water_candidate", "possible standing water"),
        ("drainage", "drainage_candidate", "drainage channel candidate"),
        ("drain", "drainage_candidate", "drainage channel candidate"),
        ("sign", "traffic_sign_candidate", "traffic sign candidate"),
        ("streetlight", "streetlight_candidate", "streetlight candidate"),
        ("lamp", "streetlight_candidate", "streetlight candidate"),
        ("Street Lamp Post", "streetlight_candidate", "streetlight candidate"),
    ],
)
def test_span_containing_a_match_term_maps_to_that_prompt(client, fake_adapter, span, class_key, label) -> None:
    detection = only_detection(client, fake_adapter, span)
    assert (detection["classKey"], detection["label"]) == (class_key, label)


@pytest.mark.parametrize("span", ["road", "water", "light", "building", "a", "sky"])
def test_bare_noun_is_unmapped_and_labelled_unclassified(client, fake_adapter, span) -> None:
    detection = only_detection(client, fake_adapter, span)
    assert detection["classKey"] == "unmapped"
    assert detection["label"] == f"{span} (unclassified)"


def test_unmapped_label_keeps_the_raw_span_trimmed_but_not_recased(client, fake_adapter, db) -> None:
    detection = only_detection(client, fake_adapter, "  Road ")
    assert detection["label"] == "Road (unclassified)"
    stored = db.execute("SELECT class_key, label FROM detections").fetchone()
    assert (stored["class_key"], stored["label"]) == ("unmapped", "Road (unclassified)")


@pytest.mark.parametrize("pack", PACKS)
def test_road_alone_is_not_upgraded_in_any_pack(client, fake_adapter, pack) -> None:
    assert only_detection(client, fake_adapter, "road", pack=pack)["classKey"] == "unmapped"


@pytest.mark.parametrize(("pack", "span"), [("insurance", "wall"), ("emergency", "tree"), ("insurance", "water")])
def test_partial_object_name_is_not_upgraded_to_a_condition(client, fake_adapter, pack, span) -> None:
    assert only_detection(client, fake_adapter, span, pack=pack)["classKey"] == "unmapped"


def test_span_matching_several_different_prompts_is_mixed_and_unmapped(client, fake_adapter) -> None:
    # Founder decision (E2 notes, 18 Dec 2026): a merged span such as this one names three
    # different prompts. Picking the first would be a weak claim, so it stays unclassified.
    detection = only_detection(client, fake_adapter, "pothole standing water drainage channel")
    assert detection["classKey"] == "unmapped"
    assert detection["label"] == "mixed: pothole standing water drainage channel (unclassified)"


def test_two_prompt_span_is_mixed_even_when_it_is_short(client, fake_adapter) -> None:
    # government: "crack" (2nd prompt) and "standing" (3rd prompt) both appear
    detection = only_detection(client, fake_adapter, "standing crack")
    assert detection["classKey"] == "unmapped"
    assert detection["label"].startswith("mixed: standing crack")


def test_mixed_span_keeps_the_trimmed_raw_text_in_its_label(client, fake_adapter) -> None:
    detection = only_detection(client, fake_adapter, "  Car Truck ", pack="government")
    assert (detection["classKey"], detection["label"]) == ("unmapped", "mixed: Car Truck (unclassified)")


def test_cracked_road_still_maps_to_road_crack(client, fake_adapter) -> None:
    detection = only_detection(client, fake_adapter, "cracked road")
    assert (detection["classKey"], detection["label"]) == ("road_surface_damage_candidate", "possible road crack")


def test_person_still_maps_to_person_present(client, fake_adapter) -> None:
    assert only_detection(client, fake_adapter, "person")["classKey"] == "person_present"


def test_car_truck_is_mixed_not_a_vehicle(client, fake_adapter) -> None:
    detection = only_detection(client, fake_adapter, "car truck")
    assert detection["classKey"] == "unmapped"
    assert detection["label"] == "mixed: car truck (unclassified)"


def test_building_wall_in_insurance_takes_the_first_matching_prompt(client, fake_adapter) -> None:
    detection = only_detection(client, fake_adapter, "building wall", pack="insurance")
    assert detection["classKey"] == "building_candidate"


def test_longer_span_containing_a_damaged_wall_term_maps_by_term(client, fake_adapter) -> None:
    detection = only_detection(client, fake_adapter, "damaged wall near gate", pack="insurance")
    assert detection["classKey"] == "damaged_wall_candidate"


@pytest.mark.parametrize("span", ["", " ", "   ", "\t"])
def test_empty_or_whitespace_labels_are_dropped(client, fake_adapter, db, span) -> None:
    fake_adapter.detections = [raw(span)]
    body = post_frame(client).json()
    assert body["detections"] == []
    assert body["status"] == "empty"
    assert db.execute("SELECT COUNT(*) AS n FROM detections").fetchone()["n"] == 0


def test_empty_labels_are_dropped_but_other_spans_kept(client, fake_adapter) -> None:
    fake_adapter.detections = [raw(""), raw("pothole", 0.7), raw("  ", 0.3), raw("water", 0.4)]
    body = post_frame(client).json()
    assert [d["score"] for d in body["detections"]] == [0.7, 0.4]
    assert [d["classKey"] for d in body["detections"]] == ["road_surface_damage_candidate", "unmapped"]
    assert body["status"] == "completed"


def test_span_matching_no_prompt_is_unmapped_with_unclassified_label(client, fake_adapter, db) -> None:
    detection = only_detection(client, fake_adapter, "banana")
    assert detection["classKey"] == "unmapped"
    assert detection["label"] == "banana (unclassified)"
    stored = db.execute("SELECT class_key, label FROM detections").fetchone()
    assert (stored["class_key"], stored["label"]) == ("unmapped", "banana (unclassified)")

