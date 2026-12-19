"""Opt-in: runs the real grounding-dino-tiny on one photo. `uv run pytest -m model`.

Needs the model in the Hugging Face cache (run with HF_HUB_OFFLINE=1) and one JPEG: the first
from public/demo/photos/, else the first over 50 KB in ~/Downloads (the Block A fallback).
Real model accuracy is judged by a person; this test only checks the result is valid and honest.
"""

import dataclasses
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import REPO_ROOT, Settings
from app.main import create_app
from app.schemas import InferenceResult
from app.vision.grounding_dino import GroundingDinoAdapter
from tests.helpers import post_frame

pytestmark = pytest.mark.model

DEMO_PHOTOS_DIR = REPO_ROOT / "public" / "demo" / "photos"
FALLBACK_PHOTOS_DIR = Path.home() / "Downloads"
MIN_PHOTO_BYTES = 50_000
LOAD_TIMEOUT_S = 180


def find_photo() -> Path:
    for folder in (DEMO_PHOTOS_DIR, FALLBACK_PHOTOS_DIR):
        if folder.is_dir():
            photos = sorted(
                p for p in folder.iterdir()
                if p.suffix.lower() in {".jpg", ".jpeg"} and p.stat().st_size >= MIN_PHOTO_BYTES
            )
            if photos:
                return photos[0]
    pytest.fail("No JPEG found in public/demo/photos or ~/Downloads for the real-model test.")


def test_real_model_returns_a_valid_honest_inference_result(tmp_path: Path) -> None:
    settings = dataclasses.replace(Settings.from_env(), data_dir=tmp_path / "data", seed_on_startup=False)
    adapter = GroundingDinoAdapter(settings)
    app = create_app(settings, vision_adapter=adapter)
    with TestClient(app, client=("127.0.0.1", 50000)) as client:
        deadline = time.monotonic() + LOAD_TIMEOUT_S
        while adapter.status == "loading" and time.monotonic() < deadline:
            time.sleep(0.5)
        assert adapter.status == "ready", f"model status: {adapter.status}"
        response = post_frame(client, data=find_photo().read_bytes())
    assert response.status_code == 200
    result = InferenceResult.model_validate(response.json())
    assert result.model.name == "IDEA-Research/grounding-dino-tiny"
    assert result.compute_device in {"mps", "cpu"}
    assert result.inference_ms > 0
    assert result.status in {"completed", "empty"}
    assert (result.status == "empty") == (not result.detections)
    for detection in result.detections:
        assert detection.label.strip()
        assert 0 <= detection.score <= 1
        box = detection.bbox
        assert box.x + box.width <= 1.0001 and box.y + box.height <= 1.0001
