import type { Observation, ReviewState } from "@/lib/schemas";

const REVIEW_STATE_TEXT: Record<ReviewState, string> = {
  needs_review: "Needs review",
  confirmed: "Confirmed",
  corrected: "Corrected",
  dismissed: "Dismissed",
  more_info_requested: "More info requested",
};

export function reviewStateText(state: string | null): string {
  if (state && state in REVIEW_STATE_TEXT) return REVIEW_STATE_TEXT[state as ReviewState];
  return state ?? "none";
}

/** Newest first. ISO-8601 UTC strings sort correctly as text; ties keep their order. */
export function newestFirst(observations: readonly Observation[]): Observation[] {
  return [...observations].sort((a, b) => (a.observedAt < b.observedAt ? 1 : a.observedAt > b.observedAt ? -1 : 0));
}

const TIME_FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

export function formatObservedAt(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : `${TIME_FORMAT.format(date)} UTC`;
}

export function observationTitle(observation: Observation): string {
  return observation.label ?? observation.classKey ?? "Unlabelled observation";
}

export type ReviewChipTone = "neutral" | "success" | "error" | "warning";

const REVIEW_CHIP: Record<ReviewState, { text: string; tone: ReviewChipTone }> = {
  needs_review: { text: "Needs review", tone: "neutral" },
  confirmed: { text: "Confirmed", tone: "success" },
  corrected: { text: "Corrected", tone: "success" },
  dismissed: { text: "Rejected", tone: "error" },
  more_info_requested: { text: "Needs follow-up", tone: "warning" },
};

/** The reviewer-facing wording and colour for a review state, as shown on the lenses banner. */
export function reviewChip(state: ReviewState): { text: string; tone: ReviewChipTone } {
  return REVIEW_CHIP[state];
}
