"""benchmark_photos.find_photos: which local photos the benchmark accepts."""

from pathlib import Path

import pytest

from scripts.benchmark_photos import find_photos

SMALL_PHOTO_BYTES = 12_000  # the founder's phone photos are 22 to 56 KB
TINY_FILE_BYTES = 2_000


def write_file(directory: Path, name: str, size: int) -> None:
    (directory / name).write_bytes(b"\xff" * size)


@pytest.fixture
def photos_dir(tmp_path: Path) -> Path:
    return tmp_path


def test_a_small_phone_photo_is_used(photos_dir: Path) -> None:
    write_file(photos_dir, "images 3.jpeg", SMALL_PHOTO_BYTES)

    photos, _note = find_photos(photos_dir)

    assert [photo.name for photo in photos] == ["images 3.jpeg"]


def test_a_tiny_file_is_still_skipped(photos_dir: Path) -> None:
    write_file(photos_dir, "icon.jpg", TINY_FILE_BYTES)

    photos, _note = find_photos(photos_dir)

    assert photos == []
