"""Domain pack routes. Packs are public configuration, readable from the LAN."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.domain.views import load_packs
from app.schemas import DomainPack, DomainPackSummary

router = APIRouter(prefix="/api/domain-packs")


@router.get("", response_model=list[DomainPackSummary], response_model_by_alias=True)
def list_domain_packs() -> list[DomainPackSummary]:
    return [
        DomainPackSummary(id=pack.id, name=pack.name, version=pack.version, prompt_count=len(pack.prompts))
        for pack in load_packs().values()
    ]


@router.get("/{pack_id}", response_model=DomainPack, response_model_by_alias=True)
def get_domain_pack(pack_id: str) -> DomainPack:
    pack = load_packs().get(pack_id)
    if pack is None:
        raise HTTPException(404, detail={"code": "not_found", "message": "Domain pack not found."})
    return pack
