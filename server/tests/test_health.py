import dataclasses

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from tests.conftest import LOOPBACK_PEER, fixed_clock
from tests.fakes import FakeVisionAdapter


def test_health_reports_vision_loading_then_ready(client: TestClient, fake_adapter: FakeVisionAdapter) -> None:
    fake_adapter.status = "loading"
    loading = client.get("/api/health").json()
    assert loading["vision"]["status"] == "loading"
    fake_adapter.status = "ready"
    ready = client.get("/api/health").json()
    assert ready["vision"] == {"status": "ready", "model": "fake-detector", "device": "cpu"}


def test_health_reports_database_and_map_mode(client: TestClient) -> None:
    body = client.get("/api/health").json()
    assert body["db"] == "ok"
    assert body["mapMode"] == "offline"
    assert {"publicAppUrl", "lanIp", "certCoversLanIp"} <= set(body)


def test_health_reports_configured_map_mode_and_public_url(settings: Settings, fake_adapter) -> None:
    configured = dataclasses.replace(settings, map_mode="online", public_app_url="https://192.168.0.6:5173")
    app = create_app(configured, clock=fixed_clock, vision_adapter=fake_adapter)
    with TestClient(app, client=LOOPBACK_PEER) as client:
        body = client.get("/api/health").json()
    assert body["mapMode"] == "online"
    assert body["publicAppUrl"] == "https://192.168.0.6:5173"


def test_health_reports_not_configured_vision(settings: Settings) -> None:
    from app.vision.unavailable import UnavailableAdapter

    app = create_app(settings, clock=fixed_clock, vision_adapter=UnavailableAdapter())
    with TestClient(app, client=LOOPBACK_PEER) as client:
        assert client.get("/api/health").json()["vision"]["status"] == "not_configured"


def test_adapter_start_is_called_once_at_startup(settings: Settings) -> None:
    class CountingAdapter(FakeVisionAdapter):
        starts = 0

        def start(self) -> None:
            type(self).starts += 1

    app = create_app(settings, clock=fixed_clock, vision_adapter=CountingAdapter())
    with TestClient(app, client=LOOPBACK_PEER):
        pass
    assert CountingAdapter.starts == 1
