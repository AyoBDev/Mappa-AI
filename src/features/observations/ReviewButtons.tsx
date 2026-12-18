import { useState } from "react";
import { Button } from "@/components/ui";
import { useDataSource } from "@/lib/DataSourceProvider";
import type { PromptSpec, ReviewRequest } from "@/lib/schemas";

interface ReviewButtonsProps {
  observationId: string;
  /** The active pack's prompts: the choices for a correction. */
  prompts: readonly PromptSpec[];
  onReviewed: () => void;
}

const SIMPLE_ACTIONS = [
  { label: "Confirm", action: "confirm" },
  { label: "Dismiss", action: "dismiss" },
  { label: "Request more info", action: "request_more_info" },
] as const;

/** One option per class key: two prompts can share a key (pothole and cracked road). */
function uniqueClasses(prompts: readonly PromptSpec[]): PromptSpec[] {
  const seen = new Set<string>();
  return prompts.filter((prompt) => !seen.has(prompt.classKey) && !!seen.add(prompt.classKey));
}

export function ReviewButtons({ observationId, prompts, onReviewed }: ReviewButtonsProps) {
  const source = useDataSource();
  const [note, setNote] = useState("");
  const [correcting, setCorrecting] = useState(false);
  const [newClassKey, setNewClassKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(request: ReviewRequest) {
    const trimmed = note.trim();
    setBusy(true);
    setError(null);
    try {
      await source.review(observationId, trimmed ? { ...request, note: trimmed } : request);
      setNote("");
      setCorrecting(false);
      setNewClassKey("");
      onReviewed();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Review failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="type-card-title flex flex-col gap-1">
        Note (optional)
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={2}
          className="type-body rounded-sm border-2 border-line bg-white p-2 font-medium focus:border-navy"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {SIMPLE_ACTIONS.map(({ label, action }) => (
          <Button key={action} size="sm" variant={action === "confirm" ? "primary" : "secondary"} disabled={busy} onClick={() => submit({ action })}>
            {label}
          </Button>
        ))}
        <Button size="sm" variant="secondary" disabled={busy || correcting} onClick={() => setCorrecting(true)}>
          Correct
        </Button>
      </div>
      {correcting && (
        <div className="flex flex-col gap-2 rounded-sm bg-mist p-3">
          <label className="type-card-title flex flex-col gap-1">
            Correct class
            <select
              value={newClassKey}
              onChange={(event) => setNewClassKey(event.target.value)}
              className="type-body h-10 rounded-sm border-2 border-line bg-white px-2 font-medium"
            >
              <option value="">Choose a class…</option>
              {uniqueClasses(prompts).map((prompt) => (
                <option key={prompt.classKey} value={prompt.classKey}>
                  {prompt.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-2">
            <Button size="sm" disabled={busy || !newClassKey} onClick={() => submit({ action: "correct", newClassKey })}>
              Submit correction
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setCorrecting(false); setNewClassKey(""); }}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="type-caption rounded-sm bg-navy p-2 font-bold text-paper">
          {error}
        </p>
      )}
    </div>
  );
}
