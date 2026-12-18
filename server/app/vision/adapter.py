"""The vision adapter interface and factory."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol

from PIL import Image

from app.config import Settings
from app.schemas import ModelInfo, PromptSpec


@dataclass(frozen=True)
class RawDetection:
    """One model output: the text the model returned, a score, and a 0..1 box."""

    phrase: str
    score: float
    x: float
    y: float
    width: float
    height: float


class VisionAdapter(Protocol):
    status: str  # loading | ready | error | not_configured
    compute_device: str

    def model_info(self) -> ModelInfo: ...

    def start(self) -> None:
        """Begin loading the model in the background. Must return immediately."""

    def infer(self, image: Image.Image, prompts: list[PromptSpec]) -> list[RawDetection]: ...


def create_adapter(settings: Settings) -> VisionAdapter:
    provider = settings.vision_provider
    if provider == "grounding_dino":
        from app.vision.grounding_dino import GroundingDinoAdapter

        return GroundingDinoAdapter(settings)
    if provider == "owlvit":
        from app.vision.owlvit import OwlVitAdapter

        return OwlVitAdapter(settings)
    from app.vision.unavailable import UnavailableAdapter

    return UnavailableAdapter()
