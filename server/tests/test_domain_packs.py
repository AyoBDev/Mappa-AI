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


@pytest.mark.parametrize("pack_id", PACK_IDS)
def test_pack_version_is_1_1_0(pack_id: str) -> None:
    assert load_packs()[pack_id].version == "1.1.0"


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
