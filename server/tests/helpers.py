"""Small helpers shared by endpoint tests."""

from __future__ import annotations

import io

from fastapi.testclient import TestClient
from PIL import Image

from app.vision.adapter import RawDetection

DEFAULT_TIMESTAMP = "2026-12-18T10:00:00Z"


def jpeg_bytes(size: tuple[int, int] = (640, 480)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, (90, 90, 90)).save(buffer, format="JPEG")
    return buffer.getvalue()


def post_frame(
    client: TestClient,
    *,
    size: tuple[int, int] = (640, 480),
    pack: str = "government",
    session: str = "test",
    data: bytes | None = None,
):
    return client.post(
        "/api/vision/infer-frame",
        files={"frame": ("frame.jpg", data if data is not None else jpeg_bytes(size), "image/jpeg")},
        data={
            "captureSessionId": session,
            "frameTimestamp": DEFAULT_TIMESTAMP,
            "domainPackId": pack,
        },
    )


def raw(phrase: str, score: float = 0.5, box: tuple[float, float, float, float] = (0.1, 0.2, 0.3, 0.4)):
    x, y, width, height = box
    return RawDetection(phrase=phrase, score=score, x=x, y=y, width=width, height=height)
