"""PUBLIC_APP_URL (set by scripts/dev.sh from the LAN IP) decides the pairing URL."""

import dataclasses

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from tests.conftest import LOOPBACK_PEER, fixed_clock
from tests.fakes import FakeVisionAdapter

LAN_URL = "https://192.168.43.7:5173"
TOKEN_PREFIX = "/capture/"


def create_session_url(settings: Settings, headers: dict | None = None) -> str:
    app = create_app(settings, clock=fixed_clock, vision_adapter=FakeVisionAdapter())
    with TestClient(app, client=LOOPBACK_PEER) as laptop:
        return laptop.post("/api/capture-sessions", headers=headers or {}).json()["pairingUrl"]


def test_the_pairing_url_starts_with_public_app_url(settings: Settings):
    configured = dataclasses.replace(settings, public_app_url=LAN_URL)

    assert create_session_url(configured).startswith(LAN_URL + TOKEN_PREFIX)


def test_a_trailing_slash_in_public_app_url_is_not_doubled(settings: Settings):
    configured = dataclasses.replace(settings, public_app_url=LAN_URL + "/")

    assert create_session_url(configured).startswith(LAN_URL + TOKEN_PREFIX)


def test_public_app_url_is_read_from_the_environment(monkeypatch):
    monkeypatch.setenv("PUBLIC_APP_URL", LAN_URL)

    assert Settings.from_env().public_app_url == LAN_URL


def test_without_public_app_url_the_address_the_laptop_used_is_the_fallback(settings: Settings):
    url = create_session_url(settings, headers={"host": "localhost:5173", "x-forwarded-proto": "https"})

    assert url.startswith("https://localhost:5173" + TOKEN_PREFIX)
