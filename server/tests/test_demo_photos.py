"""GET /api/demo/photos: the local photos the pre-flight page can use for a warm-up inference (Block G)."""

import dataclasses
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from tests.conftest import LAN_PEER, LOOPBACK_PEER, fixed_clock
from tests.fakes import FakeVisionAdapter

PHOTOS_PATH = "/api/demo/photos"


def make_client(settings: Settings, photos_dir: Path, peer: tuple[str, int]) -> Iterator[TestClient]:
    configured = dataclasses.replace(settings, demo_photos_dir=photos_dir)
    with TestClient(create_app(configured, clock=fixed_clock, vision_adapter=FakeVisionAdapter()), client=peer) as test_client:
        yield test_client


@pytest.fixture
def photos_dir(tmp_path: Path) -> Path:
    directory = tmp_path / "photos"
    directory.mkdir()
    return directory


@pytest.fixture
def laptop_client(settings: Settings, photos_dir: Path) -> Iterator[TestClient]:
    yield from make_client(settings, photos_dir, LOOPBACK_PEER)


def test_it_lists_jpeg_photos_in_name_order(laptop_client: TestClient, photos_dir: Path) -> None:
    (photos_dir / "b road.jpeg").write_bytes(b"x")
    (photos_dir / "a road.JPG").write_bytes(b"x")

    assert laptop_client.get(PHOTOS_PATH).json() == {"photos": ["a road.JPG", "b road.jpeg"]}


def test_it_ignores_the_readme_and_other_files(laptop_client: TestClient, photos_dir: Path) -> None:
    (photos_dir / "README.md").write_text("notes")
    (photos_dir / "clip.mp4").write_bytes(b"x")
    (photos_dir / "road.jpg").write_bytes(b"x")

    assert laptop_client.get(PHOTOS_PATH).json() == {"photos": ["road.jpg"]}


def test_a_missing_folder_is_an_empty_list_not_an_error(settings: Settings, tmp_path: Path) -> None:
    for client in make_client(settings, tmp_path / "does-not-exist", LOOPBACK_PEER):
        response = client.get(PHOTOS_PATH)

        assert response.status_code == 200
        assert response.json() == {"photos": []}


def test_only_the_laptop_may_ask(settings: Settings, photos_dir: Path) -> None:
    for client in make_client(settings, photos_dir, LAN_PEER):
        assert client.get(PHOTOS_PATH).status_code == 403
