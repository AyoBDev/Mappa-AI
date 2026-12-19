import { TELEMETRY_MIN_INTERVAL_MS, TELEMETRY_MIN_MOVE_METRES } from "./constants";

export interface Fix {
  latitude: number;
  longitude: number;
}

export interface SentFix extends Fix {
  sentAtMs: number;
}

const EARTH_RADIUS_METRES = 6_371_000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Great-circle distance between two fixes (haversine). */
export function distanceMetres(from: Fix, to: Fix): number {
  const dLat = toRadians(to.latitude - from.latitude);
  const dLon = toRadians(to.longitude - from.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(from.latitude)) * Math.cos(toRadians(to.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METRES * Math.asin(Math.sqrt(a));
}

/** Send the first fix, then one every 5 s, or sooner once the phone has moved over 10 m. */
export function shouldSend(last: SentFix | null, next: Fix, nowMs: number): boolean {
  if (last === null) return true;
  if (nowMs - last.sentAtMs >= TELEMETRY_MIN_INTERVAL_MS) return true;
  return distanceMetres(last, next) > TELEMETRY_MIN_MOVE_METRES;
}
