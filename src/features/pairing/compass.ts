const COMPASS_POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
const FULL_TURN_DEGREES = 360;
const DEGREES_PER_POINT = FULL_TURN_DEGREES / COMPASS_POINTS.length;

function wrapDegrees(degrees: number): number {
  return ((Math.round(degrees) % FULL_TURN_DEGREES) + FULL_TURN_DEGREES) % FULL_TURN_DEGREES;
}

/** The eight-point compass name for a heading in degrees (0 is north, 90 is east). */
export function compassPoint(degrees: number): string {
  const index = Math.round(wrapDegrees(degrees) / DEGREES_PER_POINT) % COMPASS_POINTS.length;
  return COMPASS_POINTS[index];
}

/** "142° SE", or a dash when the phone reported no heading. */
export function headingText(degrees: number | null): string {
  if (degrees === null) return "—";
  return `${wrapDegrees(degrees)}° ${compassPoint(degrees)}`;
}
