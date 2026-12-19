"""Run one frame through the vision adapter and store the result."""

from __future__ import annotations

import json
import logging
import sqlite3
import time
import uuid
from datetime import datetime

from PIL import Image

from app.schemas import (
    UNMAPPED_CLASS_KEY,
    PromptSpec,
    BBox,
    Detection,
    DomainPack,
    InferenceResult,
    InferenceStatus,
)
from app.vision.adapter import RawDetection, VisionAdapter
from app.vision.labels import is_blank, match_prompt, unmapped_label

logger = logging.getLogger("mappa.vision")

MS_PER_SECOND = 1000


def resize_for_inference(image: Image.Image, max_side_px: int) -> Image.Image:
    """Shrink so the long side is at most max_side_px. Never upscales."""
    longest = max(image.size)
    if longest <= max_side_px:
        return image
    scale = max_side_px / longest
    new_size = (max(1, round(image.width * scale)), max(1, round(image.height * scale)))
    return image.resize(new_size, Image.Resampling.BILINEAR)


def clamp_unit(value: float) -> float:
    return min(1.0, max(0.0, value))


def clamp_box(raw: RawDetection) -> BBox:
    """Clip a box to the 0..1 frame, keeping it a box (corners are clamped, not sizes)."""
    left, top = clamp_unit(raw.x), clamp_unit(raw.y)
    right, bottom = clamp_unit(raw.x + raw.width), clamp_unit(raw.y + raw.height)
    return BBox(x=left, y=top, width=right - left, height=bottom - top)


def to_detections(raw_detections: list[RawDetection], prompts: list[PromptSpec]) -> list[Detection]:
    detections: list[Detection] = []
    for raw in raw_detections:
        if is_blank(raw.phrase):
            continue
        prompt = match_prompt(raw.phrase, prompts)
        detections.append(
            Detection(
                detection_id=str(uuid.uuid4()),
                label=prompt.label if prompt else unmapped_label(raw.phrase, prompts),
                class_key=prompt.class_key if prompt else UNMAPPED_CLASS_KEY,
                score=raw.score,
                bbox=clamp_box(raw),
            )
        )
    return detections


def run_inference(
    adapter: VisionAdapter,
    image: Image.Image,
    prompts: list[PromptSpec],
) -> tuple[InferenceStatus, list[Detection], list[RawDetection], int, str | None]:
    """Returns (status, detections, raw detections, inference ms, error text)."""
    if adapter.status == "not_configured":
        return "not_configured", [], [], 0, None
    if adapter.status == "error":
        return "error", [], [], 0, "The vision model failed to load."
    started = time.perf_counter()
    try:
        raw_detections = adapter.infer(image, prompts)
    except Exception as error:  # the server must stay up whatever the model does
        logger.exception("Vision inference failed")
        elapsed = round((time.perf_counter() - started) * MS_PER_SECOND)
        return "error", [], [], elapsed, f"{type(error).__name__}: {error}"
    elapsed = round((time.perf_counter() - started) * MS_PER_SECOND)
    detections = to_detections(raw_detections, prompts)
    return ("completed" if detections else "empty"), detections, raw_detections, elapsed, None


def store_inference(
    db: sqlite3.Connection,
    *,
    inference_id: str,
    capture_session_id: str | None,
    frame_timestamp: str,
    adapter: VisionAdapter,
    pack: DomainPack,
    status: InferenceStatus,
    detections: list[Detection],
    raw_detections: list[RawDetection],
    inference_ms: int,
    error: str | None,
    created_at: datetime,
) -> None:
    info = adapter.model_info()
    stamp = created_at.isoformat()
    raw_response = json.dumps(
        {
            "rawDetections": [
                {"phrase": r.phrase, "score": r.score, "x": r.x, "y": r.y, "width": r.width, "height": r.height}
                for r in raw_detections
            ],
            "error": error,
        }
    )
    db.execute(
        "INSERT INTO vision_inferences (id, capture_session_id, frame_timestamp, model_provider, "
        "model_name, model_version, compute_device, prompt_set_id, prompt_set_version, "
        "inference_ms, status, raw_response, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            inference_id, capture_session_id, frame_timestamp, info.provider, info.name, info.version,
            adapter.compute_device, pack.id, pack.version, inference_ms, status, raw_response, stamp,
        ),
    )
    db.executemany(
        "INSERT INTO detections (id, inference_id, label, class_key, score, bbox, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            (
                d.detection_id, inference_id, d.label, d.class_key, d.score,
                json.dumps(d.bbox.model_dump()), stamp,
            )
            for d in detections
        ],
    )
    db.commit()


def build_result(
    *,
    inference_id: str,
    capture_session_id: str | None,
    frame_timestamp: str,
    adapter: VisionAdapter,
    pack: DomainPack,
    status: InferenceStatus,
    detections: list[Detection],
    inference_ms: int,
) -> InferenceResult:
    return InferenceResult(
        inference_id=inference_id,
        capture_session_id=capture_session_id,
        frame_timestamp=frame_timestamp,
        model=adapter.model_info(),
        compute_device=adapter.compute_device,
        prompt_set_id=pack.id,
        prompt_set_version=pack.version,
        inference_ms=inference_ms,
        status=status,
        detections=detections,
    )
