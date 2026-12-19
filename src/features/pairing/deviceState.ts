import { LOW_ACCURACY_THRESHOLD_METRES } from "@/features/stream/constants";
import type { StatusState } from "@/components/ui";
import type { CaptureSessionStatus, TelemetryPoint } from "@/lib/schemas";

/** The phone sends about every 5 s; three missed sends means the fix is no longer current. */
export const GPS_STALE_AFTER_MS = 15_000;

export type DeviceGpsState = "waiting" | "located" | "low_accuracy" | "stale";

export function gpsStateForTelemetry(point: TelemetryPoint | null, nowMs: number): DeviceGpsState {
  if (point === null) return "waiting";
  if (nowMs - Date.parse(point.receivedAt) > GPS_STALE_AFTER_MS) return "stale";
  return point.accuracyM !== null && point.accuracyM > LOW_ACCURACY_THRESHOLD_METRES ? "low_accuracy" : "located";
}

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;

/** 125 s → "2:05"; over an hour → "1:02:03". */
export function formatClockDuration(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const seconds = totalSeconds % SECONDS_PER_MINUTE;
  const totalMinutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
  const minutes = totalMinutes % MINUTES_PER_HOUR;
  const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  const pad = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${totalMinutes}:${pad(seconds)}`;
}

const TRANSPORT_LABELS: Record<NonNullable<CaptureSessionStatus["transport"]>, string> = {
  webrtc_local: "WebRTC (local)",
  relay: "Frame relay (fallback)",
  prerecorded: "Prerecorded clip",
};

export function transportLabel(transport: CaptureSessionStatus["transport"]): string {
  return transport ? TRANSPORT_LABELS[transport] : "Not connected";
}

const GPS_PILL_BY_STATE: Record<DeviceGpsState, StatusState> = {
  waiting: "gps_acquiring",
  located: "gps_located",
  low_accuracy: "gps_low_accuracy",
  stale: "gps_unavailable",
};

/** The header GPS pill: offline when no phone is paired, otherwise the state of its last point. */
export function gpsPillState(phoneIsPaired: boolean, point: TelemetryPoint | null, nowMs: number): StatusState {
  return phoneIsPaired ? GPS_PILL_BY_STATE[gpsStateForTelemetry(point, nowMs)] : "gps_offline";
}
