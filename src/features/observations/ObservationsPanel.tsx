import { useState } from "react";
import { cn } from "@/lib/cn";
import type { Observation } from "@/lib/schemas";
import { ObservationList } from "./ObservationList";

type Filter = "all" | "needs_review";

const FILTERS: readonly { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "needs_review", label: "Needs review" },
];

interface ObservationsPanelProps {
  observations: readonly Observation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  className?: string;
}

/** The left column of Map & Review: a count, two filters, a Synthetic switch and the list. */
export function ObservationsPanel({ observations, selectedId, onSelect, className }: ObservationsPanelProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const [showSynthetic, setShowSynthetic] = useState(true);

  const shown = observations.filter(
    (observation) => (filter === "all" || observation.reviewState === "needs_review") && (showSynthetic || !observation.isSynthetic),
  );

  return (
    <section aria-label="Observations" className={cn("flex min-h-0 flex-col gap-4 rounded-card border border-line bg-white p-6", className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="type-card-title">Observations</h2>
        <span className="type-mono rounded-pill bg-mist px-3 py-1">{observations.length} total</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1 rounded-pill bg-mist p-1">
          {FILTERS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={filter === option.value}
              onClick={() => setFilter(option.value)}
              className={cn(
                "type-caption cursor-pointer rounded-pill px-3 py-1 font-bold",
                filter === option.value ? "bg-navy text-paper" : "text-navy hover:bg-white",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        <label className="type-caption flex items-center gap-2 font-bold">
          <input type="checkbox" checked={showSynthetic} onChange={(event) => setShowSynthetic(event.target.checked)} />
          Synthetic
        </label>
      </div>
      <ObservationList observations={shown} selectedId={selectedId} onSelect={onSelect} className="min-h-0 flex-1" />
    </section>
  );
}
