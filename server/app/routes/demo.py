"""POST /api/demo/reset (reviewer only)."""

from __future__ import annotations

import sqlite3
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException

from app.config import Settings
from app.demo_reset import CONFIRMATION_PHRASE, reset_demo
from app.deps import get_db, get_now, get_settings
from app.schemas import CamelModel
from app.security import require_reviewer

router = APIRouter(prefix="/api/demo", dependencies=[Depends(require_reviewer)])


class DemoResetRequest(CamelModel):
    confirm: str | None = None
    include_live_captures: bool = False


class DemoPhotos(CamelModel):
    photos: list[str]


class DemoResetResponse(CamelModel):
    reset: bool
    include_live_captures: bool


PHOTO_SUFFIXES = {".jpg", ".jpeg"}


@router.get("/photos", response_model=DemoPhotos, response_model_by_alias=True)
def list_demo_photos(settings: Settings = Depends(get_settings)) -> DemoPhotos:
    """File names of the founder's local photos, for the pre-flight warm-up. The photos are not committed."""
    folder = settings.demo_photos_dir
    if not folder.is_dir():
        return DemoPhotos(photos=[])
    names = sorted(path.name for path in folder.iterdir() if path.suffix.lower() in PHOTO_SUFFIXES)
    return DemoPhotos(photos=names)


@router.post("/reset", response_model=DemoResetResponse, response_model_by_alias=True)
def post_reset(
    body: DemoResetRequest | None = None,
    db: sqlite3.Connection = Depends(get_db),
    settings: Settings = Depends(get_settings),
    now: datetime = Depends(get_now),
) -> DemoResetResponse:
    if body is None or body.confirm != CONFIRMATION_PHRASE:
        raise HTTPException(
            400,
            detail={
                "code": "confirmation_required",
                "message": f'Send {{"confirm": "{CONFIRMATION_PHRASE}"}} to reset the demo.',
            },
        )
    reset_demo(db, settings.evidence_dir, now, include_live_captures=body.include_live_captures, photos_dir=settings.demo_photos_dir)
    return DemoResetResponse(reset=True, include_live_captures=body.include_live_captures)
