"""The road-user prompt set: people and vehicles, shared by every domain pack.

CORE section 2, rule 9: these detect that a person or vehicle is present, labelled by type only.
Nothing here identifies anyone, reads plates or tracks an individual.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

from app.schemas import CamelModel, PromptSpec

PACKS_DIR = Path(__file__).parent / "packs"
ROAD_USERS_FILE = "road_users.json"


class RoadUserPromptSet(CamelModel):
    id: str
    version: str
    prompts: list[PromptSpec]


@lru_cache(maxsize=1)
def _load_prompt_set() -> RoadUserPromptSet:
    return RoadUserPromptSet.model_validate(json.loads((PACKS_DIR / ROAD_USERS_FILE).read_text(encoding="utf-8")))


def load_road_user_prompts() -> list[PromptSpec]:
    return list(_load_prompt_set().prompts)


def combine_prompts(pack_prompts: list[PromptSpec], road_user_prompts: list[PromptSpec]) -> list[PromptSpec]:
    """Pack prompts first (so they win ties in label mapping), then road users the pack lacks."""
    combined = list(pack_prompts)
    known_phrases = {prompt.phrase.strip().lower() for prompt in pack_prompts}
    for prompt in road_user_prompts:
        if prompt.phrase.strip().lower() not in known_phrases:
            combined.append(prompt)
    return combined
