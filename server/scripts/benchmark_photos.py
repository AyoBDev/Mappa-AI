"""Which local photos the model benchmark uses. Kept free of torch so it can be tested quickly."""

from __future__ import annotations

from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
DEMO_PHOTOS_DIR = REPO_ROOT / "public" / "demo" / "photos"
FALLBACK_PHOTOS_DIR = Path.home() / "Downloads"
JPEG_SUFFIXES = {".jpg", ".jpeg"}
IMAGE_COUNT = 10
MIN_FILE_BYTES = 10_000  # phone photos shrunk by messaging apps are 20 KB and up


def find_photos(photos_dir: Path | None) -> tuple[list[Path], str]:
    """Return IMAGE_COUNT JPEGs and a note saying where they came from."""
    if photos_dir is not None:
        source_dir, note = photos_dir, "user-supplied directory"
    elif DEMO_PHOTOS_DIR.is_dir():
        source_dir, note = DEMO_PHOTOS_DIR, "founder photos in public/demo/photos"
    else:
        source_dir, note = FALLBACK_PHOTOS_DIR, "FALLBACK local JPEGs (public/demo/photos missing)"
    candidates = sorted(
        path
        for path in source_dir.iterdir()
        if path.suffix.lower() in JPEG_SUFFIXES
        and path.stat().st_size >= MIN_FILE_BYTES
        and not path.stem.endswith(" 2")  # skip Finder duplicates
    )
    return candidates[:IMAGE_COUNT], f"{note}: {source_dir}"
