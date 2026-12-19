import type { ReviewAction, ReviewActionName } from "@/lib/schemas";
import { formatObservedAt, reviewStateText } from "./format";

const ACTION_TEXT: Record<ReviewActionName, string> = {
  confirm: "Confirmed",
  correct: "Corrected",
  dismiss: "Dismissed",
  request_more_info: "More info requested",
};

interface ReviewHistoryProps {
  actions: readonly ReviewAction[];
}

export function ReviewHistory({ actions }: ReviewHistoryProps) {
  if (actions.length === 0) return <p className="type-caption text-slate">No review actions yet.</p>;
  return (
    <ol className="flex flex-col gap-2">
      {actions.map((action) => (
        <li key={action.id} className="rounded-sm border-2 border-line bg-white p-3">
          <p className="type-body font-bold">{ACTION_TEXT[action.action]}</p>
          <p className="type-caption">
            {reviewStateText(action.previousState)} → {reviewStateText(action.newState)}
          </p>
          {action.action === "correct" && (
            <p className="type-caption">
              {action.previousClassKey ?? "none"} → {action.newClassKey ?? "none"}
            </p>
          )}
          {action.note && <p className="type-caption">Note: {action.note}</p>}
          <p className="type-caption text-slate">
            {action.reviewer}
            {action.createdAt ? ` · ${formatObservedAt(action.createdAt)}` : ""}
          </p>
        </li>
      ))}
    </ol>
  );
}
