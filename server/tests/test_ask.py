"""Ask Mappa is rule-based. Cases in shared/ask_cases.json are also run by vitest later.

mustContain is compared case-insensitively. Cases run against the seeded database
(5 synthetic records).
"""

import json
import sqlite3
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from tests.conftest import fixed_clock
from tests.fakes import FakeVisionAdapter

CASES = json.loads((Path(__file__).resolve().parents[2] / "shared" / "ask_cases.json").read_text())
CASE_IDS = [case["question"] for case in CASES]


def ask(client: TestClient, question: str, **extra):
    body = {"domainPackId": "government", "question": question, **extra}
    return client.post("/api/ask", json=body)


def existing_ids(db: sqlite3.Connection, table: str) -> set[str]:
    return {row["id"] for row in db.execute(f"SELECT id FROM {table}")}


@pytest.mark.parametrize("case", CASES, ids=CASE_IDS)
def test_shared_case(seeded_client: TestClient, case: dict) -> None:
    response = ask(seeded_client, case["question"])
    assert response.status_code == 200
    body = response.json()
    assert body["intent"] == case["expectedIntent"]
    for text in case["mustContain"]:
        assert text.lower() in body["answer"].lower()
    assert body["limitations"]


@pytest.mark.parametrize("case", CASES, ids=CASE_IDS)
def test_every_cited_id_exists(seeded_client: TestClient, seeded_db: sqlite3.Connection, case: dict) -> None:
    body = ask(seeded_client, case["question"]).json()
    assert set(body["observationIds"]) <= existing_ids(seeded_db, "observations")
    assert set(body["inferenceIds"]) <= existing_ids(seeded_db, "vision_inferences")


def test_signal_quality_answer_starts_with_no(seeded_client: TestClient) -> None:
    answer = ask(seeded_client, "How is the signal?").json()["answer"]
    assert answer.startswith("No.")
    for item in ("signal strength", "coverage", "latency", "dropped calls", "rf"):
        assert item in answer.lower()


def test_unknown_question_lists_what_can_be_answered(seeded_client: TestClient) -> None:
    body = ask(seeded_client, "Who won the match?").json()
    assert body["intent"] == "unknown"
    assert body["observationIds"] == []
    for example in ("What has been observed", "need review", "insurer", "signal"):
        assert example.lower() in body["answer"].lower()


def test_keywords_match_whole_words_only(seeded_client: TestClient) -> None:
    assert ask(seeded_client, "surfing safari").json()["intent"] == "unknown"


def test_blank_question_is_422(seeded_client: TestClient) -> None:
    assert ask(seeded_client, "   ").status_code == 422


def test_unknown_domain_pack_is_404(seeded_client: TestClient) -> None:
    response = seeded_client.post("/api/ask", json={"domainPackId": "military", "question": "hello"})
    assert response.status_code == 404


def test_non_loopback_client_is_forbidden(settings: Settings) -> None:
    app = create_app(settings, clock=fixed_clock, vision_adapter=FakeVisionAdapter())
    with TestClient(app, client=("172.20.10.3", 50000)) as lan_client:
        assert ask(lan_client, "hello").status_code == 403
