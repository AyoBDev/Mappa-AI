"""GET /api/health. Open to the LAN so the phone page can check the server is reachable."""

from __future__ import annotations

import sqlite3

from fastapi import APIRouter, Depends, Request

from app.config import Settings
from app.deps import get_db, get_settings
from app.network import certificate_covers_ip, detect_lan_ip
from app.schemas import HealthResponse, VisionHealth

router = APIRouter(prefix="/api")

CERT_FILE_NAME = "cert.pem"


def database_status(db: sqlite3.Connection) -> str:
    try:
        db.execute("SELECT 1").fetchone()
        return "ok"
    except sqlite3.Error:
        return "error"


@router.get("/health", response_model=HealthResponse, response_model_by_alias=True)
def get_health(
    request: Request,
    db: sqlite3.Connection = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> HealthResponse:
    adapter = request.app.state.adapter
    lan_ip = detect_lan_ip()
    return HealthResponse(
        db=database_status(db),
        vision=VisionHealth(
            status=adapter.status,
            model=adapter.model_info().name,
            device=adapter.compute_device,
            reason=getattr(adapter, "load_error", None),
        ),
        public_app_url=settings.public_app_url,
        lan_ip=lan_ip,
        cert_covers_lan_ip=certificate_covers_ip(settings.cert_dir / CERT_FILE_NAME, lan_ip),
        map_mode=settings.map_mode,
    )
