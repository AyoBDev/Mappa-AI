import type { HealthResponse } from "@/lib/schemas";
import type { AIStatus } from "@/features/vision/useLiveVision";

export interface HealthChip {
  /** First half of the chip: the model, or the real status when it is not ready. */
  visionText: string;
  /** Second half: the laptop's LAN address and whether the certificate covers it. */
  networkText: string;
  /** Drives the dot: lime only when the model is really ready. */
  visionOk: boolean;
  /** Why the AI is not ready, when the server said. */
  tooltip: string | null;
}

/** Same words as the AI status pill (CORE section 8), so the chip and the pill never disagree. */
const NOT_READY_TEXT: Record<Exclude<AIStatus, "ready">, string> = {
  offline: "AI VISION OFFLINE",
  error: "INFERENCE ERROR",
  not_configured: "AI VISION NOT CONFIGURED",
  loading: "AI VISION LOADING",
};

const NO_VALUE = "—";
const CERT_WARNING = "TLS: cert does not cover LAN IP";

function networkText(health: HealthResponse | null): string {
  if (!health) return `LAN ${NO_VALUE}`;
  const address = health.lanIp ?? NO_VALUE;
  return `LAN ${address} · ${health.certCoversLanIp && health.lanIp ? "TLS OK" : CERT_WARNING}`;
}

/** Everything the header health chip says, from `/api/health` and the live AI status. Nothing is invented. */
export function describeHealth(health: HealthResponse | null, aiStatus: AIStatus, reason: string | null): HealthChip {
  if (aiStatus === "ready" && health) {
    return {
      visionText: `Vision: ${health.vision.model} (${health.vision.device})`,
      networkText: networkText(health),
      visionOk: true,
      tooltip: null,
    };
  }
  const status = aiStatus === "ready" ? "offline" : aiStatus;
  return { visionText: NOT_READY_TEXT[status], networkText: networkText(health), visionOk: false, tooltip: reason };
}
