"""Template answers for Ask Mappa. Every answer returns the ids it used."""

from __future__ import annotations

import sqlite3
from collections import defaultdict

from app.ask.common import (
    Answer,
    cited,
    class_family,
    fetch_rows,
    is_road_user,
    plural,
    scoped_rows,
    synthetic_sentence,
)
from app.ask.intents import (
    BY_CATEGORY,
    INSURER_NEEDS,
    NEEDS_REVIEW,
    SESSION_SUMMARY,
    SIGNAL_QUALITY,
    QUESTION_EXAMPLES,
    UNKNOWN,
    mentions_road_users,
)
from app.schemas import AskResponse, DomainPack

STATE_PHRASES = {
    "needs_review": "needs review",
    "confirmed": "confirmed",
    "corrected": "corrected",
    "dismissed": "dismissed",
    "more_info_requested": "more info requested",
}
GENERAL_LIMITATIONS = [
    "Rule-based answer built from records stored on this laptop. No language model is used.",
    "AI detections are visual candidates until a person reviews them.",
]


def answer_session_summary(db: sqlite3.Connection, session_id: str | None) -> Answer:
    if session_id:
        rows = fetch_rows(db, "capture_session_id = ? AND is_synthetic = 0", (session_id,))
        synthetic_note = ""
        empty_text = "No observations in this session yet."
    else:
        rows = fetch_rows(db, "is_synthetic = 0")
        synthetic_count = db.execute("SELECT COUNT(*) AS n FROM observations WHERE is_synthetic = 1").fetchone()["n"]
        synthetic_note = (
            f" {synthetic_count} synthetic demo records are stored separately and not counted above."
            if synthetic_count
            else ""
        )
        empty_text = "No live observations yet."
    if not rows:
        return Answer(f"{empty_text}{synthetic_note}".strip())
    by_label: dict[str, int] = defaultdict(int)
    by_state: dict[str, int] = defaultdict(int)
    for row in rows:
        by_label[row["label"] or "unlabelled"] += 1
        by_state[row["review_state"]] += 1
    labels = ", ".join(f"{count} {label}" for label, count in by_label.items())
    states = ", ".join(f"{count} {STATE_PHRASES.get(state, state)}" for state, count in by_state.items())
    text = f"{plural(len(rows), 'observation', 'observations')}: {labels}. By review state: {states}.{synthetic_note}"
    return cited(rows, text)


def answer_needs_review(db: sqlite3.Connection, session_id: str | None) -> Answer:
    rows = [row for row in scoped_rows(db, session_id) if row["review_state"] == "needs_review"]
    if not rows:
        return Answer("No observations need review.")
    verb = "observation needs review" if len(rows) == 1 else "observations need review"
    return cited(rows, f"{len(rows)} {verb}.{synthetic_sentence(rows)}")


def answer_by_category(db: sqlite3.Connection, session_id: str | None) -> Answer:
    rows = scoped_rows(db, session_id)
    if not rows:
        return Answer("Observations by category: none recorded yet.")
    groups: dict[str, list[str]] = defaultdict(list)
    for row in rows:
        groups[class_family(row["class_key"])].append(row["id"])
    parts = "; ".join(f"{family} ({len(ids)}: {', '.join(ids)})" for family, ids in groups.items())
    return cited(rows, f"Observations by category: {parts}.{synthetic_sentence(rows)}")


def answer_people_and_vehicles(db: sqlite3.Connection, session_id: str | None) -> Answer:
    """Presence only: which saved observations show a person or vehicle. Never counts people or identifies anyone."""
    rows = [row for row in scoped_rows(db, session_id) if is_road_user(row["class_key"])]
    limit_note = "Presence only: Mappa does not count people, identify anyone or read number plates."
    if not rows:
        return Answer(f"People and vehicles: none detected as present in saved observations. {limit_note}")
    ids = ", ".join(row["id"] for row in rows)
    verb = "observation" if len(rows) == 1 else "observations"
    text = f"People and vehicles detected as present in {len(rows)} {verb}: {ids}.{synthetic_sentence(rows)} {limit_note}"
    return cited(rows, text)


def answer_insurer_needs(db: sqlite3.Connection, pack: DomainPack, selected_id: str | None) -> Answer:
    rows = fetch_rows(db, "id = ?", (selected_id,)) if selected_id else []
    subject = f"observation {rows[0]['id']}" if rows else "an observation"
    text = (
        f"For {subject} to be useful to an insurer, they would need: {'; '.join(pack.required_inputs)}. "
        f"Mappa cannot conclude: {'; '.join(pack.cannot_conclude)}."
    )
    if rows and rows[0]["is_synthetic"]:
        text += f" {rows[0]['id']} is a synthetic demo record."
    return cited(rows, text)


def answer_signal_quality(pack: DomainPack) -> Answer:
    return Answer(
        "No. Mappa looks at camera frames only and cannot tell signal quality. "
        f"It cannot conclude: {'; '.join(pack.cannot_conclude)}. "
        f"That needs: {'; '.join(pack.required_inputs)}."
    )


def answer_unknown() -> Answer:
    return Answer(f"I can answer these questions: {' '.join(example for _, example in QUESTION_EXAMPLES)}")


def build_answer(
    intent: str,
    db: sqlite3.Connection,
    packs: dict[str, DomainPack],
    session_id: str | None,
    selected_observation_id: str | None,
    question: str = "",
) -> AskResponse:
    if intent == SESSION_SUMMARY:
        answer = answer_session_summary(db, session_id)
    elif intent == NEEDS_REVIEW:
        answer = answer_needs_review(db, session_id)
    elif intent == BY_CATEGORY and mentions_road_users(question):
        answer = answer_people_and_vehicles(db, session_id)
    elif intent == BY_CATEGORY:
        answer = answer_by_category(db, session_id)
    elif intent == INSURER_NEEDS:
        answer = answer_insurer_needs(db, packs["insurance"], selected_observation_id)
    elif intent == SIGNAL_QUALITY:
        answer = answer_signal_quality(packs["telecom"])
    else:
        intent, answer = UNKNOWN, answer_unknown()
    return AskResponse(
        answer=answer.text,
        intent=intent,
        observation_ids=answer.observation_ids,
        inference_ids=answer.inference_ids,
        limitations=GENERAL_LIMITATIONS,
    )
