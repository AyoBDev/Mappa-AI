"""POST /api/ask: rule-based Ask Mappa (reviewer only)."""

from __future__ import annotations

import sqlite3

from fastapi import APIRouter, Depends, HTTPException

from app.ask.answers import build_answer
from app.ask.intents import detect_intent
from app.deps import get_db
from app.domain.views import load_packs
from app.schemas import AskRequest, AskResponse
from app.security import require_reviewer

router = APIRouter(prefix="/api", dependencies=[Depends(require_reviewer)])


@router.post("/ask", response_model=AskResponse, response_model_by_alias=True)
def ask(body: AskRequest, db: sqlite3.Connection = Depends(get_db)) -> AskResponse:
    packs = load_packs()
    if body.domain_pack_id not in packs:
        raise HTTPException(404, detail={"code": "not_found", "message": "Domain pack not found."})
    intent = detect_intent(body.question)
    return build_answer(intent, db, packs, body.session_id, body.selected_observation_id, body.question)
