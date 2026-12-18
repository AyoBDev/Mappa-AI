"""Observation routes: list, detail, review, domain view. (Create-from-capture is Block F.)"""

from __future__ import annotations

import sqlite3
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query

from app import observation_store as store
from app.config import LIST_DEFAULT_LIMIT, LIST_MAX_LIMIT
from app.deps import get_db, get_now
from app.domain.views import build_domain_view, load_packs
from app.review import apply_review
from app.schemas import (
    DomainName,
    DomainView,
    ObservationDetail,
    ObservationSummary,
    ReviewRequest,
    ReviewResult,
)
from app.security import require_reviewer

router = APIRouter(prefix="/api/observations", dependencies=[Depends(require_reviewer)])


def not_found() -> HTTPException:
    return HTTPException(404, detail={"code": "not_found", "message": "Observation not found."})


@router.get("", response_model=list[ObservationSummary], response_model_by_alias=True)
def list_observations(
    session_id: str | None = Query(None, alias="sessionId"),
    status: str | None = Query(None),
    include_synthetic: bool = Query(True, alias="includeSynthetic"),
    limit: int = Query(LIST_DEFAULT_LIMIT, ge=1, le=LIST_MAX_LIMIT),
    offset: int = Query(0, ge=0),
    db: sqlite3.Connection = Depends(get_db),
) -> list[ObservationSummary]:
    return store.list_observations(
        db,
        session_id=session_id,
        status=status,
        include_synthetic=include_synthetic,
        limit=limit,
        offset=offset,
    )


@router.get("/{observation_id}", response_model=ObservationDetail, response_model_by_alias=True)
def get_observation(observation_id: str, db: sqlite3.Connection = Depends(get_db)) -> ObservationDetail:
    try:
        return store.get_detail(db, observation_id)
    except store.ObservationNotFound:
        raise not_found() from None


@router.post("/{observation_id}/review", response_model=ReviewResult, response_model_by_alias=True)
def review_observation(
    observation_id: str,
    body: ReviewRequest,
    db: sqlite3.Connection = Depends(get_db),
    now: datetime = Depends(get_now),
) -> ReviewResult:
    try:
        row = apply_review(db, observation_id, body, now)
    except store.ObservationNotFound:
        raise not_found() from None
    return ReviewResult(id=row["id"], review_state=row["review_state"])


@router.get("/{observation_id}/domain-view", response_model=DomainView, response_model_by_alias=True)
def get_domain_view(
    observation_id: str,
    domain: DomainName = Query(...),
    db: sqlite3.Connection = Depends(get_db),
) -> DomainView:
    try:
        row = store.get_row(db, observation_id)
    except store.ObservationNotFound:
        raise not_found() from None
    return build_domain_view(row, load_packs()[domain])
