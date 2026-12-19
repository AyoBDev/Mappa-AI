import type { ManualLocation } from "@/features/observations/captureObservation";

export type ManualLocationInput =
  | { kind: "none" }
  | { kind: "place"; location: ManualLocation }
  | { kind: "invalid"; reason: string };

const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;
const BOTH_OR_NEITHER = "Enter both latitude and longitude, or leave both empty.";

function readCoordinate(text: string, limit: number): number | null {
  const value = Number(text);
  return Number.isFinite(value) && Math.abs(value) <= limit ? value : null;
}

/** Reads the two manual-location boxes: both empty (no location), both valid, or a reason it is wrong. */
export function parseManualLocation(latitudeText: string, longitudeText: string): ManualLocationInput {
  const latitudeBox = latitudeText.trim();
  const longitudeBox = longitudeText.trim();
  if (!latitudeBox && !longitudeBox) return { kind: "none" };
  if (!latitudeBox || !longitudeBox) return { kind: "invalid", reason: BOTH_OR_NEITHER };
  const latitude = readCoordinate(latitudeBox, MAX_LATITUDE);
  if (latitude === null) return { kind: "invalid", reason: `Latitude must be a number between -${MAX_LATITUDE} and ${MAX_LATITUDE}.` };
  const longitude = readCoordinate(longitudeBox, MAX_LONGITUDE);
  if (longitude === null) return { kind: "invalid", reason: `Longitude must be a number between -${MAX_LONGITUDE} and ${MAX_LONGITUDE}.` };
  return { kind: "place", location: { latitude, longitude } };
}
