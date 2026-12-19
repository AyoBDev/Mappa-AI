"""Domain packs and the read-only domain lens."""

from __future__ import annotations

import json
import sqlite3
from functools import lru_cache
from pathlib import Path

from app.domain.road_users import ROAD_USERS_FILE
from app.schemas import DomainPack, DomainView

PACKS_DIR = Path(__file__).parent / "packs"
DEFAULT_RELEVANCE_KEY = "default"


@lru_cache(maxsize=1)
def _load_packs_cached() -> dict[str, DomainPack]:
    packs: dict[str, DomainPack] = {}
    for path in sorted(PACKS_DIR.glob("*.json")):
        if path.name == ROAD_USERS_FILE:
            continue  # a shared prompt set, not a domain pack
        pack = DomainPack.model_validate(json.loads(path.read_text(encoding="utf-8")))
        packs[pack.id] = pack
    return packs


def load_packs() -> dict[str, DomainPack]:
    """All packs keyed by id. Returns a copy so callers cannot alter the cache."""
    return dict(_load_packs_cached())


def build_domain_view(observation: sqlite3.Row, pack: DomainPack) -> DomainView:
    """The observation seen through one domain pack. Pure: reads the row, writes nothing."""
    relevance = pack.relevance.get(observation["class_key"], pack.relevance[DEFAULT_RELEVANCE_KEY])
    return DomainView(
        observation_id=observation["id"],
        domain=pack.id,
        pack_version=pack.version,
        relevance=relevance,
        workflow_item=pack.workflow_item,
        workflow_actions=pack.workflow_actions,
        required_inputs=pack.required_inputs,
        can_conclude=pack.can_conclude,
        cannot_conclude=pack.cannot_conclude,
    )
