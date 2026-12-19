"""People and vehicles (CORE section 2, rule 9): presence only, labelled by type, in every domain."""

import pytest
from fastapi.testclient import TestClient

from app.domain.road_users import combine_prompts, load_road_user_prompts
from app.domain.views import load_packs
from app.schemas import PromptSpec
from app.vision.labels import match_prompt
from tests.fakes import FakeVisionAdapter
from tests.helpers import post_frame, raw

PACK_IDS = ["government", "insurance", "telecom", "emergency"]
MAX_COMBINED_PHRASES = 12
ROAD_USER_PHRASES = ["person", "car", "truck", "bus", "motorcycle", "tricycle"]
ROAD_USER_CLASS_KEYS = [
    "person_present",
    "vehicle_car",
    "vehicle_truck",
    "vehicle_bus",
    "vehicle_motorcycle",
    "vehicle_tricycle",
]


def only_detection(client: TestClient, fake_adapter: FakeVisionAdapter, span: str, pack: str = "government") -> dict:
    fake_adapter.detections = [raw(span)]
    detections = post_frame(client, pack=pack).json()["detections"]
    assert len(detections) == 1
    return detections[0]


class TestRoadUserPrompts:
    def test_the_prompt_set_lists_the_six_road_users_in_order(self) -> None:
        prompts = load_road_user_prompts()

        assert [prompt.phrase for prompt in prompts] == ROAD_USER_PHRASES
        assert [prompt.class_key for prompt in prompts] == ROAD_USER_CLASS_KEYS

    def test_the_road_user_file_is_not_listed_as_a_domain_pack(self) -> None:
        assert sorted(load_packs()) == sorted(PACK_IDS)


class TestLabelMapping:
    @pytest.mark.parametrize(
        ("span", "class_key", "label"),
        [
            ("person", "person_present", "person"),
            ("pedestrian", "person_present", "person"),
            ("car", "vehicle_car", "car"),
            ("truck", "vehicle_truck", "truck"),
            ("lorry", "vehicle_truck", "truck"),
            ("bus", "vehicle_bus", "bus"),
            ("minibus", "vehicle_bus", "bus"),
            ("motorcycle", "vehicle_motorcycle", "motorcycle"),
            ("motorbike", "vehicle_motorcycle", "motorcycle"),
            ("tricycle", "vehicle_tricycle", "tricycle (keke)"),
            ("rickshaw", "vehicle_tricycle", "tricycle (keke)"),
        ],
    )
    @pytest.mark.parametrize("pack_id", PACK_IDS)
    def test_a_road_user_span_maps_to_its_class_in_every_domain(
        self, client, fake_adapter, pack_id, span, class_key, label
    ) -> None:
        detection = only_detection(client, fake_adapter, span, pack=pack_id)

        assert (detection["classKey"], detection["label"]) == (class_key, label)

    def test_a_span_matching_a_pack_prompt_and_a_road_user_prompt_is_mixed(self) -> None:
        # Changed deliberately (founder decision, 18 Dec 2026): two different prompts matching one
        # span is a merged span and stays unmapped; it used to take the pack prompt.
        pack_prompt = PromptSpec(phrase="car wreck", class_key="wreck_candidate", label="wreck", match_terms=["car"])

        prompts = combine_prompts([pack_prompt], load_road_user_prompts())
        matched = match_prompt("parked car", prompts)  # not an exact phrase: both match by term

        assert matched is None

    def test_a_span_that_is_only_a_road_user_still_maps_when_the_pack_has_other_prompts(self) -> None:
        pack_prompt = PromptSpec(phrase="pothole", class_key="p", label="pothole", match_terms=["pothole"])

        matched = match_prompt("truck", combine_prompts([pack_prompt], load_road_user_prompts()))

        assert matched is not None and matched.class_key == "vehicle_truck"


class TestCombinedPrompts:
    @pytest.mark.parametrize("pack_id", PACK_IDS)
    def test_the_model_is_given_the_pack_phrases_first_then_the_road_user_phrases(
        self, client, fake_adapter, pack_id
    ) -> None:
        post_frame(client, pack=pack_id)

        sent = [prompt.phrase for prompt in fake_adapter.calls[-1][1]]
        pack_phrases = [prompt.phrase for prompt in load_packs()[pack_id].prompts]
        assert sent == pack_phrases + ROAD_USER_PHRASES

    @pytest.mark.parametrize("pack_id", PACK_IDS)
    def test_there_are_at_most_twelve_phrases(self, client, fake_adapter, pack_id) -> None:
        post_frame(client, pack=pack_id)

        assert len(fake_adapter.calls[-1][1]) <= MAX_COMBINED_PHRASES

    def test_a_phrase_the_pack_already_has_is_not_sent_twice(self) -> None:
        pack_prompt = PromptSpec(phrase="Truck", class_key="x", label="truck", match_terms=["truck"])

        combined = combine_prompts([pack_prompt], load_road_user_prompts())

        assert [p.phrase.lower() for p in combined].count("truck") == 1

    def test_an_unmatched_span_is_still_unclassified_not_a_road_user(self, client, fake_adapter) -> None:
        detection = only_detection(client, fake_adapter, "banana")

        assert detection["classKey"] == "unmapped"
        assert detection["label"] == "banana (unclassified)"


class TestPackVersions:
    @pytest.mark.parametrize("pack_id", PACK_IDS)
    def test_every_pack_has_its_expected_version(self, pack_id) -> None:
        assert load_packs()[pack_id].version == ("1.3.0" if pack_id == "telecom" else "1.2.0")

    @pytest.mark.parametrize("pack_id", PACK_IDS)
    @pytest.mark.parametrize("class_key", ROAD_USER_CLASS_KEYS)
    def test_every_pack_says_why_each_road_user_matters_there(self, pack_id, class_key) -> None:
        relevance = load_packs()[pack_id].relevance

        assert class_key in relevance
        assert relevance[class_key] != relevance["default"]

    @pytest.mark.parametrize("pack_id", PACK_IDS)
    def test_every_pack_refuses_to_identify_people_or_vehicles(self, pack_id) -> None:
        cannot_conclude = " | ".join(load_packs()[pack_id].cannot_conclude).lower()

        assert "identity of any person or vehicle" in cannot_conclude
        assert "number plates" in cannot_conclude

    @pytest.mark.parametrize(
        ("pack_id", "expected_relevance", "expected_cannot_conclude"),
        [
            ("government", "Traffic and pedestrian context near the asset.", ["traffic volume from a single frame", "vehicle ownership"]),
            ("insurance", "Vehicles or people present at the location at capture time.", ["vehicle damage or liability", "who was involved"]),
            ("telecom", "Context only: access or obstruction near equipment.", ["network use by people present"]),
            (
                "emergency",
                "People or vehicles near a possible hazard; requires human triage.",
                ["number of people affected", "anyone's condition", "dispatch decisions"],
            ),
        ],
    )
    def test_each_pack_has_its_own_road_user_wording(
        self, pack_id, expected_relevance, expected_cannot_conclude
    ) -> None:
        pack = load_packs()[pack_id]

        assert pack.relevance["person_present"] == expected_relevance
        joined = " | ".join(pack.cannot_conclude).lower()
        for item in expected_cannot_conclude:
            assert item in joined
