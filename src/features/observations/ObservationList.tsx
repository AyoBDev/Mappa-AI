import { LabelTag } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { Observation } from "@/lib/schemas";
import { formatObservedAt, newestFirst, observationTitle, reviewChip, reviewStateText, type ReviewChipTone } from "./format";

const CHIP_CLASSES: Record<ReviewChipTone, string> = {
  neutral: "bg-mist text-navy",
  success: "bg-success-soft text-success",
  error: "bg-error-soft text-error",
  warning: "bg-warning-soft text-warning",
};

interface ObservationListProps {
  observations: readonly Observation[];
  selectedId?: string | null;
  onSelect: (id: string) => void;
  className?: string;
}

export function ObservationList({ observations, selectedId, onSelect, className }: ObservationListProps) {
  if (observations.length === 0) {
    return <p className="type-body p-4 text-slate">No observations saved yet.</p>;
  }
  return (
    <ul className={cn("flex flex-col gap-2 overflow-y-auto", className)}>
      {newestFirst(observations).map((observation) => {
        const selected = observation.id === selectedId;
        return (
          <li key={observation.id}>
            <button
              type="button"
              onClick={() => onSelect(observation.id)}
              aria-current={selected ? "true" : undefined}
              className={cn(
                "flex w-full cursor-pointer flex-col gap-1 rounded-card border p-4 text-left",
                selected ? "border-navy bg-lime" : "border-line bg-mist hover:border-navy",
              )}
            >
              <span className="type-card-title">{observationTitle(observation)}</span>
              <span className="type-mono text-slate">
                {observation.id} · {formatObservedAt(observation.observedAt)}
              </span>
              <span className={cn("type-caption w-fit rounded-pill px-3 py-0.5 font-bold", CHIP_CLASSES[reviewChip(observation.reviewState).tone])}>
                {reviewStateText(observation.reviewState)}
              </span>
              <span className="flex flex-wrap gap-1">
                {observation.isSynthetic && <LabelTag kind="synthetic" />}
                {observation.locationSource === "manual" && <LabelTag kind="manual_location" />}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
