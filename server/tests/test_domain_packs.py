import pytest

from app.domain.views import load_packs

MAX_PROMPTS = 6
PACK_IDS = ["government", "insurance", "telecom", "emergency"]

REQUIRED_CANNOT_CONCLUDE = {
    "insurance": ["flood probability", "premium", "insured value", "underwriting"],
    "telecom": ["signal strength", "coverage", "latency", "dropped calls"],
    "emergency": ["declaring an incident", "dispatching responders", "route safety"],
}


@pytest.mark.parametrize("pack_id", PACK_IDS)
def test_every_prompt_has_lowercase_match_terms(pack_id: str) -> None:
    for prompt in load_packs()[pack_id].prompts:
        assert prompt.match_terms, prompt.phrase
        for term in prompt.match_terms:
            assert term.strip() and term == term.lower(), (prompt.phrase, term)


EXPECTED_VERSIONS = {"government": "1.2.0", "insurance": "1.2.0", "telecom": "1.3.0", "emergency": "1.2.0"}


@pytest.mark.parametrize("pack_id", PACK_IDS)
def test_pack_version_matches_its_prompt_set(pack_id: str) -> None:
    assert load_packs()[pack_id].version == EXPECTED_VERSIONS[pack_id]


def test_telecom_pack_looks_for_road_excavation_and_ties_it_to_fibre_damage_without_overclaiming() -> None:
    telecom = load_packs()["telecom"]
    excavation = next(prompt for prompt in telecom.prompts if prompt.class_key == "road_excavation_candidate")
    assert excavation.label == "possible road excavation"
    assert {"excavation", "trench"} <= set(excavation.match_terms)
    text = telecom.relevance["road_excavation_candidate"]
    assert "road works" in text and "fibre" in text
    assert "does not show where any cable runs" in text
    assert any("before any digging" in action for action in telecom.workflow_actions)
    cannot = " | ".join(telecom.cannot_conclude).lower()
    assert "where any cable runs" in cannot
    assert "whether any cable has been cut" in cannot


def test_all_four_packs_load() -> None:
    assert sorted(load_packs()) == sorted(PACK_IDS)


@pytest.mark.parametrize("pack_id", PACK_IDS)
def test_pack_has_at_most_six_prompts_and_required_fields(pack_id: str) -> None:
    pack = load_packs()[pack_id]
    assert 1 <= len(pack.prompts) <= MAX_PROMPTS
    assert pack.id == pack_id
    assert pack.version
    assert pack.workflow_item
    assert pack.workflow_actions
    assert pack.can_conclude
    assert pack.cannot_conclude
    assert pack.required_inputs
    assert "default" in pack.relevance
    for prompt in pack.prompts:
        assert prompt.phrase.strip()
        assert prompt.class_key
        assert prompt.label


@pytest.mark.parametrize("pack_id", list(REQUIRED_CANNOT_CONCLUDE))
def test_pack_lists_required_cannot_conclude_items(pack_id: str) -> None:
    cannot_conclude = " | ".join(load_packs()[pack_id].cannot_conclude).lower()
    for item in REQUIRED_CANNOT_CONCLUDE[pack_id]:
        assert item in cannot_conclude


def test_insurance_and_telecom_required_inputs() -> None:
    packs = load_packs()
    insurance_inputs = " | ".join(packs["insurance"].required_inputs).lower()
    assert "property records" in insurance_inputs
    assert "licensed hazard data" in insurance_inputs
    assert "policy" in insurance_inputs
    telecom_inputs = " | ".join(packs["telecom"].required_inputs).lower()
    assert "rf" in telecom_inputs
    emergency_inputs = " | ".join(packs["emergency"].required_inputs).lower()
    assert "verified incident feeds" in emergency_inputs
    assert "human dispatch oversight" in emergency_inputs
