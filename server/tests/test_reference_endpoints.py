"""Read-only reference data for the Domain Packs page: the questions Ask understands and the vision rules."""

import dataclasses

from fastapi.testclient import TestClient

from app.ask.intents import QUESTION_EXAMPLES, UNKNOWN, detect_intent
from app.config import Settings
from app.domain.road_users import load_road_user_prompts
from app.main import create_app
from tests.conftest import fixed_clock
from tests.fakes import FakeVisionAdapter

LAN_PEER = ("172.20.10.3", 50000)
SUPPORTED_INTENTS = ["session_summary", "needs_review", "by_category", "insurer_needs", "signal_quality"]


# GET /api/ask/intents


def test_ask_intents_lists_the_five_supported_intents_each_with_an_example(client: TestClient) -> None:
    body = client.get("/api/ask/intents").json()
    assert [item["intent"] for item in body] == SUPPORTED_INTENTS
    for item in body:
        assert set(item) == {"intent", "example"}
        assert item["example"].strip().endswith("?")


def test_ask_intents_never_lists_unknown(client: TestClient) -> None:
    assert UNKNOWN not in [item["intent"] for item in client.get("/api/ask/intents").json()]


def test_every_listed_example_is_detected_as_its_own_intent() -> None:
    for intent, example in QUESTION_EXAMPLES:
        assert detect_intent(example) == intent, example


def test_unknown_answer_offers_the_same_examples_the_endpoint_lists(client: TestClient) -> None:
    answer = client.post("/api/ask", json={"domainPackId": "government", "question": "xyzzy"}).json()["answer"]
    for _, example in QUESTION_EXAMPLES:
        assert example in answer


def test_ask_intents_are_readable_from_the_lan(app) -> None:
    with TestClient(app, client=LAN_PEER) as lan_client:
        assert lan_client.get("/api/ask/intents").status_code == 200


def test_asking_a_question_is_still_laptop_only(app) -> None:
    with TestClient(app, client=LAN_PEER) as lan_client:
        response = lan_client.post("/api/ask", json={"domainPackId": "government", "question": "summary?"})
    assert response.status_code == 403


# GET /api/vision/rules


def test_vision_rules_reports_model_thresholds_and_road_users(client: TestClient, settings: Settings) -> None:
    body = client.get("/api/vision/rules").json()
    assert body["modelId"] == settings.vision_model_id
    assert body["boxThreshold"] == settings.box_threshold
    assert body["textThreshold"] == settings.text_threshold
    expected = [prompt.model_dump(by_alias=True) for prompt in load_road_user_prompts()]
    assert body["roadUsers"] == expected
    assert len(body["roadUsers"]) == 6
    assert set(body["roadUsers"][0]) == {"phrase", "classKey", "label", "matchTerms"}


def test_vision_rules_follow_the_settings(settings: Settings) -> None:
    custom = dataclasses.replace(
        settings, vision_model_id="example/other-model", box_threshold=0.5, text_threshold=0.4
    )
    app = create_app(custom, clock=fixed_clock, vision_adapter=FakeVisionAdapter())
    with TestClient(app, client=("127.0.0.1", 50000)) as custom_client:
        body = custom_client.get("/api/vision/rules").json()
    assert (body["modelId"], body["boxThreshold"], body["textThreshold"]) == ("example/other-model", 0.5, 0.4)


def test_vision_rules_are_readable_from_the_lan(app) -> None:
    with TestClient(app, client=LAN_PEER) as lan_client:
        assert lan_client.get("/api/vision/rules").status_code == 200


def test_inference_is_still_laptop_only(app) -> None:
    with TestClient(app, client=LAN_PEER) as lan_client:
        response = lan_client.post(
            "/api/vision/infer-frame",
            files={"frame": ("f.jpg", b"x", "image/jpeg")},
            data={"frameTimestamp": "2026-12-19T10:00:00Z", "domainPackId": "government"},
        )
    assert response.status_code == 403
