"""Shared helpers for Ask Mappa answers."""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass, field

from app.privacy import PERSON_CLASS_KEY

CLASS_KEY_SUFFIX = "_candidate"
ROAD_USER_FAMILY = "people and vehicles"
VEHICLE_CLASS_PREFIX = "vehicle_"


@dataclass
class Answer:
    text: str
    observation_ids: list[str] = field(default_factory=list)
    inference_ids: list[str] = field(default_factory=list)


def plural(count: int, singular: str, plural_form: str) -> str:
    return f"{count} {singular if count == 1 else plural_form}"


def synthetic_sentence(rows: list[sqlite3.Row]) -> str:
    """" 4 of these are synthetic demo records." when any cited row is synthetic."""
    count = sum(1 for row in rows if row["is_synthetic"])
    if count == 0:
        return ""
    if count == 1:
        return " 1 of these is a synthetic demo record."
    return f" {count} of these are synthetic demo records."


def fetch_rows(db: sqlite3.Connection, where: str = "", params: tuple = ()) -> list[sqlite3.Row]:
    clause = f"WHERE {where}" if where else ""
    return db.execute(
        f"SELECT * FROM observations {clause} ORDER BY observed_at DESC, created_at DESC, id DESC", params
    ).fetchall()


def scoped_rows(db: sqlite3.Connection, session_id: str | None) -> list[sqlite3.Row]:
    if session_id:
        return fetch_rows(db, "capture_session_id = ?", (session_id,))
    return fetch_rows(db)


def cited(rows: list[sqlite3.Row], text: str) -> Answer:
    """An answer that cites the ids (and inference ids) of the rows it was built from."""
    inference_ids = sorted({row["inference_id"] for row in rows if row["inference_id"]})
    return Answer(text, [row["id"] for row in rows], inference_ids)


def is_road_user(class_key: str | None) -> bool:
    key = class_key or ""
    return key == PERSON_CLASS_KEY or key.startswith(VEHICLE_CLASS_PREFIX)


def class_family(class_key: str | None) -> str:
    if is_road_user(class_key):
        return ROAD_USER_FAMILY
    key = class_key or "unclassified"
    return key.removesuffix(CLASS_KEY_SUFFIX).replace("_", " ")
