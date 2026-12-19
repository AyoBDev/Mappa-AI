"""GET /api/evidence/{id}: the saved JPEG for an observation (reviewer only)."""

from __future__ import annotations

import sqlite3

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse

from app.config import Settings
from app.deps import get_db, get_settings
from app.evidence_files import safe_evidence_path
from app.security import require_reviewer

router = APIRouter(prefix="/api/evidence", dependencies=[Depends(require_reviewer)])


def evidence_not_found() -> HTTPException:
    return HTTPException(404, detail={"code": "not_found", "message": "Evidence not found."})


@router.get("/{evidence_id}")
def get_evidence(
    evidence_id: str,
    db: sqlite3.Connection = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> FileResponse:
    row = db.execute(
        "SELECT storage_path, media_type FROM evidence_assets WHERE id = ?", (evidence_id,)
    ).fetchone()
    if row is None:
        raise evidence_not_found()
    path = safe_evidence_path(settings.evidence_dir, row["storage_path"])
    if path is None or not path.is_file():
        raise evidence_not_found()
    return FileResponse(path, media_type=row["media_type"] or "image/jpeg")
