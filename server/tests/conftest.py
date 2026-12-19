import dataclasses
import sqlite3
from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.config import Settings
from app.db import create_schema, get_connection

FIXED_NOW = datetime(2026, 12, 18, 10, 0, 0, tzinfo=UTC)
LOOPBACK_PEER = ("127.0.0.1", 50000)


def fixed_clock() -> datetime:
    return FIXED_NOW


@pytest.fixture
def connection(tmp_path: Path) -> sqlite3.Connection:
    """A fresh SQLite database with the schema, one per test."""
    conn = get_connection(tmp_path / "mappa.db")
    create_schema(conn)
    return conn


@pytest.fixture
def evidence_dir(tmp_path: Path) -> Path:
    path = tmp_path / "evidence"
    path.mkdir()
    return path


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    """Settings pointing at a temp data dir and an empty photos folder, with startup seeding off.

    The real public/demo/photos may hold analysed demo photos; tests must not depend on them.
    """
    return dataclasses.replace(
        Settings(), data_dir=tmp_path / "data", demo_photos_dir=tmp_path / "no-photos", seed_on_startup=False
    )


@pytest.fixture
def fake_adapter():
    from tests.fakes import FakeVisionAdapter

    return FakeVisionAdapter()


@pytest.fixture
def app(settings: Settings, fake_adapter) -> FastAPI:
    from app.main import create_app

    return create_app(settings, clock=fixed_clock, vision_adapter=fake_adapter)


@pytest.fixture
def client(app: FastAPI) -> Iterator[TestClient]:
    with TestClient(app, client=LOOPBACK_PEER) as test_client:
        yield test_client


@pytest.fixture
def db(client: TestClient, settings: Settings) -> Iterator[sqlite3.Connection]:
    """A second connection to the app's database file, for arranging and checking rows."""
    connection = get_connection(settings.db_path)
    yield connection
    connection.close()


LAN_PEER = ("192.168.0.20", 50001)
LAN_APP_URL = "https://192.168.0.10:5173"


class MutableClock:
    """A clock the test can move forward, to test expiry without sleeping."""

    def __init__(self, start: datetime = FIXED_NOW) -> None:
        self.now = start

    def __call__(self) -> datetime:
        return self.now

    def advance(self, **delta) -> None:
        from datetime import timedelta

        self.now = self.now + timedelta(**delta)


@pytest.fixture
def clock() -> MutableClock:
    return MutableClock()


@pytest.fixture
def session_app(settings: Settings, fake_adapter, clock: MutableClock) -> FastAPI:
    """An app with a movable clock and a known public URL, for pairing and signalling tests."""
    from app.main import create_app

    with_url = dataclasses.replace(settings, public_app_url=LAN_APP_URL)
    return create_app(with_url, clock=clock, vision_adapter=fake_adapter)


@pytest.fixture
def laptop(session_app: FastAPI) -> Iterator[TestClient]:
    """The reviewer on the laptop itself (loopback)."""
    with TestClient(session_app, client=LOOPBACK_PEER) as test_client:
        yield test_client


@pytest.fixture
def phone(session_app: FastAPI, laptop: TestClient) -> TestClient:
    """A phone on the Wi-Fi: a LAN address, so reviewer routes must refuse it."""
    return TestClient(session_app, client=LAN_PEER)


def insert_observation(
    db: sqlite3.Connection,
    observation_id: str,
    class_key: str,
    label: str,
    *,
    review_state: str = "needs_review",
    is_synthetic: int = 0,
    source_type: str = "live_phone",
    capture_session_id: str | None = None,
) -> None:
    db.execute(
        "INSERT INTO observations (id, source_type, capture_session_id, observed_at, latitude, "
        "longitude, location_source, class_key, label, original_class_key, review_state, "
        "is_synthetic, created_at) VALUES (?, ?, ?, ?, 8.5, 4.55, 'gps', ?, ?, ?, ?, ?, ?)",
        (
            observation_id,
            source_type,
            capture_session_id,
            FIXED_NOW.isoformat(),
            class_key,
            label,
            class_key,
            review_state,
            is_synthetic,
            FIXED_NOW.isoformat(),
        ),
    )
    db.commit()


@pytest.fixture
def seeded_client(settings: Settings) -> Iterator[TestClient]:
    """An app that seeds D-001..D-005 on startup (the state the Ask and reset tests need)."""
    from app.main import create_app
    from tests.fakes import FakeVisionAdapter

    seeded = dataclasses.replace(settings, seed_on_startup=True)
    seeded_app = create_app(seeded, clock=fixed_clock, vision_adapter=FakeVisionAdapter())
    with TestClient(seeded_app, client=LOOPBACK_PEER) as test_client:
        yield test_client


@pytest.fixture
def seeded_db(seeded_client: TestClient, settings: Settings) -> Iterator[sqlite3.Connection]:
    connection = get_connection(settings.db_path)
    yield connection
    connection.close()
