"""Map the text span a detector returned back to the pack prompt it came from.

Grounding DINO returns the matched span ("road", "water", sometimes ""), not the full prompt
phrase. A bare noun must never be upgraded to a damage or condition class (CORE section 2,
rule 1), so a span maps to a prompt only on strong evidence. Rules, in order:
1. Empty or whitespace-only spans are dropped (the caller skips them).
2. An exact (case-insensitive) match with a prompt phrase wins.
3. Otherwise the first prompt in pack order whose matchTerms include a term that appears in the
   span (case-insensitive substring) wins.
4. No match: the caller uses classKey "unmapped" and the label "<raw span> (unclassified)".
"""

from __future__ import annotations

from app.schemas import PromptSpec

UNCLASSIFIED_SUFFIX = " (unclassified)"


def normalise(text: str) -> str:
    return " ".join(text.lower().split())


def is_blank(span: str) -> bool:
    return not span.strip()


def unclassified_label(span: str) -> str:
    return span.strip() + UNCLASSIFIED_SUFFIX


def _contains_a_match_term(span: str, prompt: PromptSpec) -> bool:
    return any(normalise(term) in span for term in prompt.match_terms if term.strip())


def match_prompt(span: str, prompts: list[PromptSpec]) -> PromptSpec | None:
    """The prompt a returned span belongs to, or None when nothing matches."""
    cleaned = normalise(span)
    if not cleaned:
        return None
    for prompt in prompts:
        if normalise(prompt.phrase) == cleaned:
            return prompt
    for prompt in prompts:
        if _contains_a_match_term(cleaned, prompt):
            return prompt
    return None
