"""Shared model-loading behaviour for the transformers adapters."""

from __future__ import annotations

import logging
import threading

from PIL import Image

from app.config import Settings
from app.schemas import ModelInfo, PromptSpec
from app.vision.adapter import RawDetection

logger = logging.getLogger("mappa.vision")


def pick_device(requested: str) -> str:
    """The requested device when available, else cpu. Imported lazily: torch is heavy."""
    import torch

    if requested == "mps" and not torch.backends.mps.is_available():
        logger.warning("MPS requested but not available; using cpu")
        return "cpu"
    return requested


def normalise_box(
    left: float, top: float, right: float, bottom: float, width: int, height: int
) -> tuple[float, float, float, float]:
    """Pixel corners to (x, y, width, height) as 0..1 fractions of the image, clipped to the frame."""

    def unit(value: float) -> float:
        return min(1.0, max(0.0, value))

    x0, y0 = unit(left / width), unit(top / height)
    x1, y1 = unit(right / width), unit(bottom / height)
    return x0, y0, x1 - x0, y1 - y0


class TransformersAdapter:
    """Loads the model once in a background thread. Subclasses implement load() and detect()."""

    provider = "transformers"

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.status = "loading"
        self.compute_device = settings.vision_device
        self.load_error: str | None = None
        self._thread: threading.Thread | None = None

    def model_info(self) -> ModelInfo:
        import transformers

        return ModelInfo(
            provider=self.provider,
            name=self.settings.vision_model_id,
            version=f"transformers-{transformers.__version__}",
        )

    def start(self) -> None:
        if self._thread is not None:
            return
        # transformers resolves its classes lazily; doing that in the background thread while the
        # app starts raced and once raised ImportError. Resolve here, on the calling thread.
        try:
            self.resolve_model_classes()
        except Exception as error:
            self._record_load_failure(error)
            return
        self._thread = threading.Thread(target=self._load, name="vision-model-load", daemon=True)
        self._thread.start()

    def wait_for_load(self, timeout: float | None = None) -> None:
        """Block until the loader thread finishes (used by tests and health checks)."""
        if self._thread is not None:
            self._thread.join(timeout)

    def _load(self) -> None:
        try:
            self.compute_device = pick_device(self.settings.vision_device)
            self.load()
            self.status = "ready"
        except Exception as error:  # report through /api/health instead of crashing the server
            self._record_load_failure(error)

    def _record_load_failure(self, error: Exception) -> None:
        logger.exception("Vision model failed to load", exc_info=error)
        self.load_error = f"{type(error).__name__}: {error}"
        self.status = "error"

    def resolve_model_classes(self) -> None:
        """Import torch and the transformers classes this adapter needs. Runs on the main thread."""
        raise NotImplementedError

    def load(self) -> None:
        raise NotImplementedError

    def infer(self, image: Image.Image, prompts: list[PromptSpec]) -> list[RawDetection]:
        if self.status != "ready":
            raise RuntimeError(f"Vision model is {self.status}")
        return self.detect(image, prompts)

    def detect(self, image: Image.Image, prompts: list[PromptSpec]) -> list[RawDetection]:
        raise NotImplementedError

    def synchronise(self) -> None:
        """Wait for queued device work so timings are real."""
        if self.compute_device == "mps":
            import torch

            torch.mps.synchronize()
