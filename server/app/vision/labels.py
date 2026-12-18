"""Map the text span a detector returned back to the pack prompt it came from.

Grounding DINO returns the matched span ("road", "water", sometimes ""), not the full prompt
phrase. Rules, in order:
1. Empty or whitespace-only spans are dropped (the caller skips them).
2. An exact (case-insensitive) match with a prompt phrase wins.
3. Otherwise the prompt sharing the most whole words with the span wins; a span that is only
   part of a word (at least MIN_SUBSTRING_CHARS long) still matches a phrase containing it.
4. Ties go to the prompt that comes first in pack order.
5. No match: the caller uses classKey "unmapped".
"""

from __future__ import annotations

from app.schemas import PromptSpec

MIN_SUBSTRING_CHARS = 3


def normalise(text: str) -> str:
    return " ".join(text.lower().split())


def is_blank(span: str) -> bool:
    return not span.strip()


def _match_score(span: str, phrase: str) -> tuple[int, int]:
    """(shared whole words, 1 if the phrase contains the span as text else 0)."""
    shared_words = len(set(span.split()) & set(phrase.split()))
    contains = int(len(span) >= MIN_SUBSTRING_CHARS and span in phrase)
    return shared_words, contains


def match_prompt(span: str, prompts: list[PromptSpec]) -> PromptSpec | None:
    """The prompt a returned span belongs to, or None when nothing matches."""
    cleaned = normalise(span)
    if not cleaned:
        return None
    for prompt in prompts:
        if normalise(prompt.phrase) == cleaned:
            return prompt
    best: PromptSpec | None = None
    best_score = (0, 0)
    for prompt in prompts:
        score = _match_score(cleaned, normalise(prompt.phrase))
        if score > best_score:  # strict: the first prompt wins ties
            best, best_score = prompt, score
    return best
