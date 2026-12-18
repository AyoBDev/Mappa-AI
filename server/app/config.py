"""One Settings object, read from the environment (CORE section 9)."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

SERVER_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = SERVER_DIR.parent

DEFAULT_VISION_PROVIDER = "grounding_dino"
DEFAULT_VISION_MODEL_ID = "IDEA-Research/grounding-dino-tiny"
DEFAULT_VISION_DEVICE = "mps"
DEFAULT_BOX_THRESHOLD = 0.30
DEFAULT_TEXT_THRESHOLD = 0.25
DEFAULT_PAIRING_TTL_MINUTES = 10
DEFAULT_MAP_MODE = "offline"
MAX_INFERENCE_SIDE_PX = 800
MAX_PROMPTS_PER_PACK = 6
# A saved observation takes the GPS point received nearest to the moment of saving, within this window.
GPS_MATCH_WINDOW_SECONDS = 30
EVIDENCE_MEDIA_TYPE = "image/jpeg"
EVIDENCE_JPEG_QUALITY = 92  # only used when a frame had to be re-encoded after blurring
LIST_DEFAULT_LIMIT = 100
LIST_MAX_LIMIT = 500


def _resolve_data_dir(value: str | None) -> Path:
    if not value:
        return SERVER_DIR / "data"
    path = Path(value)
    return path if path.is_absolute() else REPO_ROOT / path


@dataclass(frozen=True)
class Settings:
    data_dir: Path = field(default_factory=lambda: SERVER_DIR / "data")
    public_app_url: str = ""
    vision_provider: str = DEFAULT_VISION_PROVIDER
    vision_model_id: str = DEFAULT_VISION_MODEL_ID
    vision_device: str = DEFAULT_VISION_DEVICE
    box_threshold: float = DEFAULT_BOX_THRESHOLD
    text_threshold: float = DEFAULT_TEXT_THRESHOLD
    pairing_ttl_minutes: int = DEFAULT_PAIRING_TTL_MINUTES
    map_mode: str = DEFAULT_MAP_MODE
    cert_dir: Path = field(default_factory=lambda: REPO_ROOT / "certs")
    max_inference_side_px: int = MAX_INFERENCE_SIDE_PX
    seed_on_startup: bool = True
    demo_photos_dir: Path = field(default_factory=lambda: REPO_ROOT / "public" / "demo" / "photos")

    @property
    def db_path(self) -> Path:
        return self.data_dir / "mappa.db"

    @property
    def evidence_dir(self) -> Path:
        return self.data_dir / "evidence"

    @classmethod
    def from_env(cls) -> "Settings":
        env = os.environ
        return cls(
            data_dir=_resolve_data_dir(env.get("DATA_DIR")),
            public_app_url=env.get("PUBLIC_APP_URL", ""),
            vision_provider=env.get("VISION_PROVIDER", DEFAULT_VISION_PROVIDER),
            vision_model_id=env.get("VISION_MODEL_ID", DEFAULT_VISION_MODEL_ID),
            vision_device=env.get("VISION_DEVICE", DEFAULT_VISION_DEVICE),
            box_threshold=float(env.get("VISION_BOX_THRESHOLD", DEFAULT_BOX_THRESHOLD)),
            text_threshold=float(env.get("VISION_TEXT_THRESHOLD", DEFAULT_TEXT_THRESHOLD)),
            pairing_ttl_minutes=int(env.get("PAIRING_TTL_MINUTES", DEFAULT_PAIRING_TTL_MINUTES)),
            map_mode=env.get("VITE_MAP_MODE", DEFAULT_MAP_MODE),
            cert_dir=Path(env["CERT_DIR"]) if env.get("CERT_DIR") else REPO_ROOT / "certs",
        )
