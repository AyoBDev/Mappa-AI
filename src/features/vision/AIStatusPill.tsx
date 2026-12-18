import { Button, Caption, StatusPill, type StatusState } from "@/components/ui";
import type { AIStatus } from "./useLiveVision";

export const PILL_FOR_STATUS: Record<AIStatus, StatusState> = {
  ready: "ai_ready",
  loading: "ai_loading",
  offline: "ai_offline",
  error: "inference_error",
  not_configured: "ai_not_configured",
};

interface AIStatusPillProps {
  status: AIStatus;
  /** Why the model is offline, when the server said. */
  reason: string | null;
  onRetry: () => void;
}

/** The model's honest state. Offline can be retried; the video is never affected. */
export function AIStatusPill({ status, reason, onRetry }: AIStatusPillProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <StatusPill state={PILL_FOR_STATUS[status]} channel="AI" />
      {status === "offline" && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      )}
      {status === "offline" && reason && <Caption>{reason}</Caption>}
    </div>
  );
}
