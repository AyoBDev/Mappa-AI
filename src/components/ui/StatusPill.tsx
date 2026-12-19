import { cn } from "@/lib/cn";

/** States are carried by words, fills and borders only: no new colours (CORE section 8). */
export type StatusState =
  | "live"
  | "connecting"
  | "reconnecting"
  | "stream_offline"
  | "ai_offline"
  | "ai_not_configured"
  | "inference_error"
  | "ai_loading"
  | "ai_ready"
  | "gps_offline"
  | "stopped"
  | "clip_playing"
  | "gps_acquiring"
  | "gps_located"
  | "gps_low_accuracy"
  | "gps_unavailable";

type Variant = "live" | "connecting" | "offline";

const STATES: Record<StatusState, { text: string; variant: Variant }> = {
  live: { text: "LIVE", variant: "live" },
  connecting: { text: "CONNECTING", variant: "connecting" },
  reconnecting: { text: "RECONNECTING", variant: "connecting" },
  stream_offline: { text: "STREAM OFFLINE", variant: "offline" },
  ai_offline: { text: "AI VISION OFFLINE", variant: "offline" },
  ai_not_configured: { text: "AI VISION NOT CONFIGURED", variant: "offline" },
  inference_error: { text: "INFERENCE ERROR", variant: "offline" },
  ai_loading: { text: "AI VISION LOADING", variant: "connecting" },
  ai_ready: { text: "AI VISION READY", variant: "live" },
  gps_offline: { text: "GPS OFFLINE", variant: "offline" },
  stopped: { text: "STOPPED", variant: "offline" },
  clip_playing: { text: "CLIP PLAYING", variant: "live" },
  gps_acquiring: { text: "GPS ACQUIRING", variant: "connecting" },
  gps_located: { text: "GPS LOCATED", variant: "live" },
  gps_low_accuracy: { text: "GPS LOW ACCURACY", variant: "connecting" },
  gps_unavailable: { text: "GPS UNAVAILABLE", variant: "offline" },
};

const VARIANT_CLASSES: Record<Variant, string> = {
  live: "border-navy bg-navy text-lime",
  connecting: "border-dashed border-navy bg-white text-navy",
  offline: "border-navy bg-navy text-paper",
};

interface StatusPillProps {
  state: StatusState;
  /** Names what the pill describes ("Stream", "AI", "GPS") for screen readers. */
  channel?: string;
  className?: string;
}

export function StatusPill({ state, channel, className }: StatusPillProps) {
  const { text, variant } = STATES[state];
  return (
    <span
      role="status"
      aria-label={channel ? `${channel}: ${text}` : text}
      className={cn(
        "type-caption inline-flex h-8 items-center gap-2 rounded-pill border-2 px-3 font-bold whitespace-nowrap",
        VARIANT_CLASSES[variant],
        className,
      )}
    >
      {variant === "live" && <span data-dot aria-hidden className="size-2 rounded-pill bg-lime" />}
      {text}
    </span>
  );
}
