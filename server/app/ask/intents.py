"""Ask Mappa intent detection. Rule-based keywords, no language model."""

from __future__ import annotations

import re

SESSION_SUMMARY = "session_summary"
NEEDS_REVIEW = "needs_review"
BY_CATEGORY = "by_category"
INSURER_NEEDS = "insurer_needs"
SIGNAL_QUALITY = "signal_quality"
UNKNOWN = "unknown"

# Words that make a by_category question about people and vehicles (CORE section 2, rule 9).
ROAD_USER_KEYWORDS = (
    "people", "person", "pedestrian", "pedestrians", "vehicle", "vehicles", "car", "cars", "truck", "trucks",
    "lorry", "lorries", "bus", "buses", "motorcycle", "motorcycles", "motorbike", "motorbikes", "tricycle",
    "tricycles", "keke", "traffic",
)

# Checked in this order, so a question that mentions both signal and insurance is a signal question.
INTENT_KEYWORDS: list[tuple[str, tuple[str, ...]]] = [
    (SIGNAL_QUALITY, ("signal", "coverage", "network", "rf")),
    (INSURER_NEEDS, ("insurer", "insurers", "insurance", "property")),
    (NEEDS_REVIEW, ("review", "pending", "unreviewed")),
    (
        BY_CATEGORY,
        ("road", "roads", "drainage", "water", "asset", "assets", "category", "categories") + ROAD_USER_KEYWORDS,
    ),
    (SESSION_SUMMARY, ("observed", "summary", "what has")),
]

# One example question per supported intent. The Ask card, the Domain Packs page and the "I can answer
# these questions" reply all read this list, so the examples cannot drift from the intents.
QUESTION_EXAMPLES: list[tuple[str, str]] = [
    (SESSION_SUMMARY, "What has been observed in this session?"),
    (NEEDS_REVIEW, "Which observations need review?"),
    (BY_CATEGORY, "What do we have by category (road, drainage, water, asset)?"),
    (INSURER_NEEDS, "What would an insurer need?"),
    (SIGNAL_QUALITY, "Is the signal good here?"),
]

WORD_PATTERN = re.compile(r"[a-z0-9]+")


def _normalised(question: str) -> str:
    """Lower-case words joined by single spaces and padded, so keywords match whole words only."""
    return f" {' '.join(WORD_PATTERN.findall(question.lower()))} "


def mentions_road_users(question: str) -> bool:
    text = _normalised(question)
    return any(f" {keyword} " in text for keyword in ROAD_USER_KEYWORDS)


def detect_intent(question: str) -> str:
    text = _normalised(question)
    for intent, keywords in INTENT_KEYWORDS:
        if any(f" {keyword} " in text for keyword in keywords):
            return intent
    return UNKNOWN
