"""Applying review actions (CORE section 7, Block B review rules)."""

from __future__ import annotations

import sqlite3
import uuid
from datetime import datetime

from app.domain.views import load_packs
from app.observation_store import get_row
from app.schemas import ReviewRequest

DEMO_REVIEWER = "demo-reviewer"
PACK_ORDER = ["government", "insurance", "telecom", "emergency"]

STATE_AFTER_ACTION = {
    "confirm": "confirmed",
    "correct": "corrected",
    "dismiss": "dismissed",
    "request_more_info": "more_info_requested",
}


def label_for_class(class_key: str) -> str:
    """The pack label for a class key, else the key written as words."""
    packs = load_packs()
    for pack_id in PACK_ORDER:
        for prompt in packs[pack_id].prompts:
            if prompt.class_key == class_key:
                return prompt.label
    return class_key.replace("_", " ")


def apply_review(
    db: sqlite3.Connection, observation_id: str, request: ReviewRequest, now: datetime
) -> sqlite3.Row:
    """Change the review state and append one history row, in one transaction.

    original_class_key is never written here.
    """
    row = get_row(db, observation_id)
    previous_state, previous_class = row["review_state"], row["class_key"]
    new_state = STATE_AFTER_ACTION[request.action]
    new_class, new_label = previous_class, row["label"]
    if request.action == "correct":
        new_class = request.new_class_key.strip()
        new_label = label_for_class(new_class)
    with db:
        db.execute(
            "UPDATE observations SET review_state = ?, class_key = ?, label = ? WHERE id = ?",
            (new_state, new_class, new_label, observation_id),
        )
        db.execute(
            "INSERT INTO review_actions (id, observation_id, action, previous_state, new_state, "
            "previous_class_key, new_class_key, note, reviewer, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                str(uuid.uuid4()), observation_id, request.action, previous_state, new_state,
                previous_class, new_class, request.note, DEMO_REVIEWER, now.isoformat(),
            ),
        )
    return get_row(db, observation_id)
