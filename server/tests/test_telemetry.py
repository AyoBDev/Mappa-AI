"""Telemetry: the phone posts its position with its secret; the laptop reads the latest point."""

import sqlite3

import pytest
from fastapi.testclient import TestClient

from tests.conftest import MutableClock
from tests.session_helpers import PHONE_SECRET_HEADER, create_paired_session

VALID_POINT = {
    "capturedAt": "2026-12-18T09:59:58Z",
    "latitude": 8.4966,
    "longitude": 4.5421,
    "accuracyM": 12.5,
    "headingDeg": 90,
}


def post_point(phone: TestClient, session_id: str, secret: str | None, body: dict | None = None):
    headers = {PHONE_SECRET_HEADER: secret} if secret is not None else {}
    return phone.post(
        f"/api/capture-sessions/{session_id}/telemetry",
        json=VALID_POINT if body is None else body,
        headers=headers,
    )


def stored_points(db: sqlite3.Connection, session_id: str) -> list[sqlite3.Row]:
    return db.execute(
        "SELECT * FROM telemetry_points WHERE capture_session_id = ?", (session_id,)
    ).fetchall()


class TestPhoneSecret:
    def test_no_secret_is_refused(self, laptop: TestClient, phone: TestClient, db: sqlite3.Connection):
        paired = create_paired_session(laptop, phone)

        assert post_point(phone, paired.session_id, None).status_code == 403
        assert stored_points(db, paired.session_id) == []

    def test_wrong_secret_is_refused(self, laptop: TestClient, phone: TestClient, db: sqlite3.Connection):
        paired = create_paired_session(laptop, phone)

        assert post_point(phone, paired.session_id, "not-the-secret").status_code == 403
        assert stored_points(db, paired.session_id) == []

    def test_a_secret_from_another_session_is_refused(self, laptop: TestClient, phone: TestClient):
        first = create_paired_session(laptop, phone)
        second = create_paired_session(laptop, phone)

        assert post_point(phone, second.session_id, first.phone_secret).status_code == 403

    def test_an_unknown_session_is_refused_without_saying_it_does_not_exist(self, phone: TestClient):
        assert post_point(phone, "no-such-session", "anything").status_code == 403


class TestStoringPoints:
    def test_a_valid_point_is_stored_with_the_time_the_server_received_it(
        self, laptop: TestClient, phone: TestClient, db: sqlite3.Connection, clock: MutableClock
    ):
        paired = create_paired_session(laptop, phone)
        clock.advance(seconds=5)

        response = post_point(phone, paired.session_id, paired.phone_secret)

        assert response.status_code == 204
        (row,) = stored_points(db, paired.session_id)
        assert row["captured_at"] == "2026-12-18T09:59:58Z"
        assert row["received_at"] == "2026-12-18T10:00:05+00:00"
        assert (row["latitude"], row["longitude"]) == (8.4966, 4.5421)
        assert (row["accuracy_m"], row["heading_deg"]) == (12.5, 90)

    def test_accuracy_and_heading_are_optional(
        self, laptop: TestClient, phone: TestClient, db: sqlite3.Connection
    ):
        paired = create_paired_session(laptop, phone)

        response = post_point(
            phone, paired.session_id, paired.phone_secret, {"latitude": 8.5, "longitude": 4.5}
        )

        assert response.status_code == 204
        (row,) = stored_points(db, paired.session_id)
        assert row["accuracy_m"] is None
        assert row["heading_deg"] is None

    def test_the_reviewer_sees_the_latest_point_on_the_session(
        self, laptop: TestClient, phone: TestClient, clock: MutableClock
    ):
        paired = create_paired_session(laptop, phone)
        post_point(phone, paired.session_id, paired.phone_secret)
        clock.advance(seconds=5)
        newer = {**VALID_POINT, "latitude": 8.5, "longitude": 4.55}
        post_point(phone, paired.session_id, paired.phone_secret, newer)

        last = laptop.get(f"/api/capture-sessions/{paired.session_id}").json()["lastTelemetry"]

        assert (last["latitude"], last["longitude"]) == (8.5, 4.55)
        assert last["receivedAt"] == "2026-12-18T10:00:05+00:00"
        assert last["accuracyM"] == 12.5


class TestRefusedPoints:
    def test_after_the_session_ends_the_phone_is_refused(
        self, laptop: TestClient, phone: TestClient, db: sqlite3.Connection
    ):
        paired = create_paired_session(laptop, phone)
        laptop.post(f"/api/capture-sessions/{paired.session_id}/end")

        assert post_point(phone, paired.session_id, paired.phone_secret).status_code == 403
        assert stored_points(db, paired.session_id) == []

    @pytest.mark.parametrize(
        "bad_fields",
        [
            {"latitude": 91},
            {"latitude": -90.5},
            {"longitude": 180.5},
            {"longitude": -181},
            {"accuracyM": -1},
            {"headingDeg": 361},
        ],
    )
    def test_out_of_range_values_are_rejected(
        self, laptop: TestClient, phone: TestClient, db: sqlite3.Connection, bad_fields: dict
    ):
        paired = create_paired_session(laptop, phone)

        response = post_point(phone, paired.session_id, paired.phone_secret, {**VALID_POINT, **bad_fields})

        assert response.status_code == 422
        assert stored_points(db, paired.session_id) == []
