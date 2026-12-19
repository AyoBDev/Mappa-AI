"""POST /api/vision/infer-frame (reviewer only) and GET /api/vision/rules (public reference data)."""

from __future__ import annotations

import io
import sqlite3
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from PIL import Image, UnidentifiedImageError

from app.config import Settings
from app.deps import get_db, get_now, get_settings
from app.domain.road_users import combine_prompts, load_road_user_prompts
from app.domain.views import load_packs
from app.schemas import InferenceResult, VisionRules
from app.security import require_reviewer
from app.vision import service

router = APIRouter(prefix="/api/vision", dependencies=[Depends(require_reviewer)])
# What the model is asked to look for is configuration, readable from the LAN like the domain packs.
public_router = APIRouter(prefix="/api/vision")


@public_router.get("/rules", response_model=VisionRules, response_model_by_alias=True)
def get_vision_rules(settings: Settings = Depends(get_settings)) -> VisionRules:
    return VisionRules(
        model_id=settings.vision_model_id,
        box_threshold=settings.box_threshold,
        text_threshold=settings.text_threshold,
        road_users=load_road_user_prompts(),
    )


def decode_image(data: bytes) -> Image.Image:
    try:
        image = Image.open(io.BytesIO(data))
        image.load()
        return image.convert("RGB")
    except (UnidentifiedImageError, OSError) as error:
        raise HTTPException(
            400, detail={"code": "invalid_image", "message": "The frame could not be read as an image."}
        ) from error


@router.post("/infer-frame", response_model=InferenceResult, response_model_by_alias=True)
def infer_frame(
    request: Request,
    frame: UploadFile = File(...),
    frame_timestamp: str = Form(..., alias="frameTimestamp"),
    domain_pack_id: str = Form(..., alias="domainPackId"),
    capture_session_id: str | None = Form(None, alias="captureSessionId"),
    db: sqlite3.Connection = Depends(get_db),
    settings: Settings = Depends(get_settings),
    now: datetime = Depends(get_now),
) -> InferenceResult:
    pack = load_packs().get(domain_pack_id)
    if pack is None:
        raise HTTPException(404, detail={"code": "not_found", "message": "Domain pack not found."})
    adapter = request.app.state.adapter
    if adapter.status == "loading":
        raise HTTPException(
            503, detail={"code": "model_loading", "message": "The vision model is still loading."}
        )
    prompts = combine_prompts(pack.prompts, load_road_user_prompts())
    image = service.resize_for_inference(decode_image(frame.file.read()), settings.max_inference_side_px)

    lock = request.app.state.inference_lock
    if not lock.acquire(blocking=False):
        raise HTTPException(
            429, detail={"code": "busy", "message": "Another frame is being analysed. Skip this one."}
        )
    try:
        status, detections, raw_detections, inference_ms, error = service.run_inference(adapter, image, prompts)
    finally:
        lock.release()

    inference_id = str(uuid.uuid4())
    service.store_inference(
        db,
        inference_id=inference_id,
        capture_session_id=capture_session_id,
        frame_timestamp=frame_timestamp,
        adapter=adapter,
        pack=pack,
        status=status,
        detections=detections,
        raw_detections=raw_detections,
        inference_ms=inference_ms,
        error=error,
        created_at=now,
    )
    return service.build_result(
        inference_id=inference_id,
        capture_session_id=capture_session_id,
        frame_timestamp=frame_timestamp,
        adapter=adapter,
        pack=pack,
        status=status,
        detections=detections,
        inference_ms=inference_ms,
    )
