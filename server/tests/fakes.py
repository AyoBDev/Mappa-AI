"""Test doubles. Never imported by app code."""

from __future__ import annotations

import threading

from PIL import Image

from app.schemas import ModelInfo
from app.schemas import PromptSpec
from app.vision.adapter import RawDetection

FAKE_MODEL = ModelInfo(provider="fake", name="fake-detector", version="test")


class FakeVisionAdapter:
    """Returns fixed detections. Records calls. Can block, fail, or report a status."""

    def __init__(
        self,
        detections: list[RawDetection] | None = None,
        status: str = "ready",
        device: str = "cpu",
    ) -> None:
        self.status = status
        self.compute_device = device
        self.detections = detections if detections is not None else []
        self.error: Exception | None = None
        self.calls: list[tuple[tuple[int, int], list[PromptSpec]]] = []
        self.entered = threading.Event()
        self.release = threading.Event()
        self.release.set()

    def model_info(self) -> ModelInfo:
        return FAKE_MODEL

    def start(self) -> None:
        """Mirror the real adapters' background load hook; the fake is ready immediately."""

    def infer(self, image: Image.Image, prompts: list[PromptSpec]) -> list[RawDetection]:
        self.calls.append((image.size, list(prompts)))
        self.entered.set()
        self.release.wait(timeout=5)
        if self.error is not None:
            raise self.error
        return list(self.detections)
