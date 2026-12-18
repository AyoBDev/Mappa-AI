"""Helpers for tests that create and pair capture sessions."""

from __future__ import annotations

from dataclasses import dataclass

from fastapi.testclient import TestClient

PHONE_SECRET_HEADER = "X-Phone-Secret"
DEVICE_LABEL = "Test phone"


@dataclass
class CreatedSession:
    session_id: str
    pairing_url: str
    pairing_code: str
    token: str


@dataclass
class PairedSession:
    session_id: str
    phone_secret: str


def create_session(laptop: TestClient) -> CreatedSession:
    body = laptop.post("/api/capture-sessions").json()
    return CreatedSession(
        session_id=body["sessionId"],
        pairing_url=body["pairingUrl"],
        pairing_code=body["pairingCode"],
        token=body["pairingUrl"].rsplit("/", 1)[-1],
    )


def pair_with_token(phone: TestClient, token: str, device_label: str = DEVICE_LABEL):
    return phone.post("/api/capture-sessions/pair", json={"token": token, "deviceLabel": device_label})


def pair_with_code(phone: TestClient, code: str, device_label: str = DEVICE_LABEL):
    return phone.post("/api/capture-sessions/pair", json={"code": code, "deviceLabel": device_label})


def create_paired_session(laptop: TestClient, phone: TestClient) -> PairedSession:
    created = create_session(laptop)
    body = pair_with_token(phone, created.token).json()
    return PairedSession(session_id=body["sessionId"], phone_secret=body["phoneSecret"])
