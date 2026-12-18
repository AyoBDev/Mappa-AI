"""Adapter used when no model is configured. It never invents boxes."""

from __future__ import annotations

from PIL import Image

from app.schemas import ModelInfo, PromptSpec
from app.vision.adapter import RawDetection

NOT_CONFIGURED_DEVICE = "none"


class UnavailableAdapter:
    status = "not_configured"
    compute_device = NOT_CONFIGURED_DEVICE

    def model_info(self) -> ModelInfo:
        return ModelInfo(provider="none", name="not configured", version="")

    def start(self) -> None:
        """Nothing to load."""

    def infer(self, image: Image.Image, prompts: list[PromptSpec]) -> list[RawDetection]:
        return []
