"""Pairing: a reviewer creates a session; a phone joins it once with a link token or a code."""

import re
import sqlite3

from fastapi.testclient import TestClient

from app.config import Settings
from app.security import hash_secret
from tests.conftest import LAN_APP_URL, MutableClock
from tests.session_helpers import (
    create_session,
    pair_with_code,
    pair_with_token,
)

EXPIRED_MESSAGE = "This link has expired. Ask for a new code."
WRONG_CODES_BEFORE_LOCKOUT = 5


def wrong_code_for(real_code: str) -> str:
    return "000000" if real_code != "000000" else "111111"


def stored_session(connection: sqlite3.Connection, session_id: str) -> sqlite3.Row:
    return connection.execute("SELECT * FROM capture_sessions WHERE id = ?", (session_id,)).fetchone()


class TestCreateSession:
    def test_returns_a_pairing_url_with_the_token_and_a_six_digit_code(self, laptop: TestClient):
        response = laptop.post("/api/capture-sessions")

        assert response.status_code == 200
        body = response.json()
        assert re.fullmatch(r"\d{6}", body["pairingCode"])
        assert body["pairingUrl"].startswith(f"{LAN_APP_URL}/capture/")
        assert len(body["pairingUrl"].rsplit("/", 1)[-1]) >= 32
        assert body["sessionId"]

    def test_expiry_is_the_configured_number_of_minutes_after_creation(
        self, laptop: TestClient, settings: Settings
    ):
        body = laptop.post("/api/capture-sessions").json()

        assert body["expiresAt"] == "2026-12-18T10:10:00+00:00"
        assert settings.pairing_ttl_minutes == 10

    def test_stores_only_hashes_of_the_token_and_the_code(self, laptop: TestClient, db: sqlite3.Connection):
        created = create_session(laptop)

        row = stored_session(db, created.session_id)
        assert row["pairing_token_hash"] == hash_secret(created.token)
        assert row["pairing_code_hash"] == hash_secret(created.pairing_code)
        stored_text = " ".join(str(value) for value in tuple(row))
        assert created.token not in stored_text
        assert created.pairing_code not in stored_text
        assert row["status"] == "created"

    def test_reviewer_only(self, phone: TestClient):
        assert phone.post("/api/capture-sessions").status_code == 403


class TestPairWithToken:
    def test_pairs_once_and_returns_a_phone_secret_stored_only_as_a_hash(
        self, laptop: TestClient, phone: TestClient, db: sqlite3.Connection
    ):
        created = create_session(laptop)

        response = pair_with_token(phone, created.token, "Galaxy test")

        assert response.status_code == 200
        body = response.json()
        assert body["sessionId"] == created.session_id
        row = stored_session(db, created.session_id)
        assert row["status"] == "paired"
        assert row["device_label"] == "Galaxy test"
        assert row["transport"] == "webrtc_local"
        assert row["pairing_used_at"] is not None
        assert row["phone_secret_hash"] == hash_secret(body["phoneSecret"])
        assert body["phoneSecret"] not in " ".join(str(value) for value in tuple(row))

    def test_a_used_token_is_refused_with_the_expired_message(self, laptop: TestClient, phone: TestClient):
        created = create_session(laptop)
        assert pair_with_token(phone, created.token).status_code == 200

        again = pair_with_token(phone, created.token)

        assert again.status_code == 410
        assert again.json()["error"]["message"] == EXPIRED_MESSAGE

    def test_an_expired_token_is_refused(self, laptop: TestClient, phone: TestClient, clock: MutableClock):
        created = create_session(laptop)
        clock.advance(minutes=10, seconds=1)

        response = pair_with_token(phone, created.token)

        assert response.status_code == 410
        assert response.json()["error"]["message"] == EXPIRED_MESSAGE

    def test_an_unknown_token_is_not_found(self, phone: TestClient):
        assert pair_with_token(phone, "not-a-real-token").status_code == 404

    def test_needs_a_token_or_a_code(self, phone: TestClient):
        assert phone.post("/api/capture-sessions/pair", json={"deviceLabel": "x"}).status_code == 422


class TestPairWithCode:
    def test_pairing_by_code_works(self, laptop: TestClient, phone: TestClient):
        created = create_session(laptop)

        response = pair_with_code(phone, created.pairing_code)

        assert response.status_code == 200
        assert response.json()["sessionId"] == created.session_id

    def test_a_used_code_is_refused(self, laptop: TestClient, phone: TestClient):
        created = create_session(laptop)
        pair_with_code(phone, created.pairing_code)

        assert pair_with_code(phone, created.pairing_code).status_code == 410

    def test_five_wrong_codes_fail_the_session_and_even_the_right_code_is_then_refused(
        self, laptop: TestClient, phone: TestClient, db: sqlite3.Connection
    ):
        created = create_session(laptop)
        wrong = wrong_code_for(created.pairing_code)

        for _ in range(WRONG_CODES_BEFORE_LOCKOUT):
            assert pair_with_code(phone, wrong).status_code == 404

        row = stored_session(db, created.session_id)
        assert row["failed_pair_attempts"] == WRONG_CODES_BEFORE_LOCKOUT
        assert row["status"] == "failed"
        sixth = pair_with_code(phone, created.pairing_code)
        assert sixth.status_code == 410
        assert stored_session(db, created.session_id)["status"] == "failed"

    def test_four_wrong_codes_do_not_lock_the_session(self, laptop: TestClient, phone: TestClient):
        created = create_session(laptop)
        wrong = wrong_code_for(created.pairing_code)
        for _ in range(WRONG_CODES_BEFORE_LOCKOUT - 1):
            pair_with_code(phone, wrong)

        assert pair_with_code(phone, created.pairing_code).status_code == 200

    def test_a_wrong_code_with_no_open_session_is_not_found(self, phone: TestClient):
        assert pair_with_code(phone, "123456").status_code == 404


class TestReadAndEndSession:
    def test_reviewer_reads_the_session_status(self, laptop: TestClient, phone: TestClient):
        created = create_session(laptop)
        assert laptop.get(f"/api/capture-sessions/{created.session_id}").json()["status"] == "created"
        pair_with_token(phone, created.token, "Galaxy test")

        body = laptop.get(f"/api/capture-sessions/{created.session_id}").json()

        assert body["status"] == "paired"
        assert body["transport"] == "webrtc_local"
        assert body["deviceLabel"] == "Galaxy test"
        assert body["lastTelemetry"] is None
        assert body["startedAt"] == "2026-12-18T10:00:00+00:00"
        assert body["endedAt"] is None

    def test_unknown_session_is_not_found(self, laptop: TestClient):
        assert laptop.get("/api/capture-sessions/nope").status_code == 404

    def test_the_phone_cannot_read_a_session(self, laptop: TestClient, phone: TestClient):
        created = create_session(laptop)
        assert phone.get(f"/api/capture-sessions/{created.session_id}").status_code == 403

    def test_end_marks_the_session_ended_and_is_repeatable(
        self, laptop: TestClient, phone: TestClient, db: sqlite3.Connection, clock: MutableClock
    ):
        created = create_session(laptop)
        pair_with_token(phone, created.token)
        clock.advance(minutes=3)

        first = laptop.post(f"/api/capture-sessions/{created.session_id}/end")
        second = laptop.post(f"/api/capture-sessions/{created.session_id}/end")

        assert first.status_code == 200
        assert second.status_code == 200
        row = stored_session(db, created.session_id)
        assert row["status"] == "ended"
        assert row["ended_at"] == "2026-12-18T10:03:00+00:00"

    def test_the_phone_cannot_end_a_session(self, laptop: TestClient, phone: TestClient):
        created = create_session(laptop)
        assert phone.post(f"/api/capture-sessions/{created.session_id}/end").status_code == 403

    def test_ending_an_unknown_session_is_not_found(self, laptop: TestClient):
        assert laptop.post("/api/capture-sessions/nope/end").status_code == 404

    def test_an_ended_session_cannot_be_paired(self, laptop: TestClient, phone: TestClient):
        created = create_session(laptop)
        laptop.post(f"/api/capture-sessions/{created.session_id}/end")

        assert pair_with_token(phone, created.token).status_code == 410

