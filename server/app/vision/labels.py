"""Map the text span a detector returned back to the pack prompt it came from.

Grounding DINO returns the matched span ("road", "water", sometimes ""), not the full prompt
phrase. A bare noun must never be upgraded to a damage or condition class (CORE section 2,
rule 1), so a span maps to a prompt only on strong evidence. Rules, in order:
1. Empty or whitespace-only spans are dropped (the caller skips them).
2. An exact (case-insensitive) match with a prompt phrase wins.
3. Otherwise, if exactly one prompt has a matchTerm that appears in the span (case-insensitive
   substring), that prompt wins.
4. If two or more DIFFERENT prompts match, the span is merged ("mixed"): classKey "unmapped" and
   the label "mixed: <raw span> (unclassified)". Picking the first would be a weak claim
   (founder decision, 18 Dec 2026).
5. No match: classKey "unmapped" and the label "<raw span> (unclassified)".
"""

from __future__ import annotations

from app.schemas import PromptSpec

UNCLASSIFIED_SUFFIX = " (unclassified)"
MIXED_PREFIX = "mixed: "


def normalise(text: str) -> str:
    return " ".join(text.lower().split())


def is_blank(span: str) -> bool:
    return not span.strip()


def unclassified_label(span: str) -> str:
    return span.strip() + UNCLASSIFIED_SUFFIX


def _contains_a_match_term(span: str, prompt: PromptSpec) -> bool:
    return any(normalise(term) in span for term in prompt.match_terms if term.strip())


def _prompts_matching_terms(span: str, prompts: list[PromptSpec]) -> list[PromptSpec]:
    return [prompt for prompt in prompts if _contains_a_match_term(span, prompt)]


def is_mixed_span(span: str, prompts: list[PromptSpec]) -> bool:
    """True when the span merges words from two or more different prompts."""
    cleaned = normalise(span)
    if not cleaned or any(normalise(prompt.phrase) == cleaned for prompt in prompts):
        return False
    return len(_prompts_matching_terms(cleaned, prompts)) > 1


def unmapped_label(span: str, prompts: list[PromptSpec]) -> str:
    """Label for a span that got no class: says so when it is a merge of several prompts."""
    label = unclassified_label(span)
    return MIXED_PREFIX + label if is_mixed_span(span, prompts) else label


def match_prompt(span: str, prompts: list[PromptSpec]) -> PromptSpec | None:
    """The prompt a returned span belongs to, or None when nothing (or too much) matches."""
    cleaned = normalise(span)
    if not cleaned:
        return None
    for prompt in prompts:
        if normalise(prompt.phrase) == cleaned:
            return prompt
    matches = _prompts_matching_terms(cleaned, prompts)
    return matches[0] if len(matches) == 1 else None
