/** Web Mercator maths for the device marker's accuracy circle. */

const EARTH_CIRCUMFERENCE_METRES = 40_075_016.686;
/** MapLibre draws the world at 512 px wide at zoom 0, doubling with every zoom level. */
const WORLD_SIZE_PX_AT_ZOOM_ZERO = 512;
const RING_ATTRIBUTE = "data-accuracy-ring";
const RING_CLASS = "absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-pill border border-navy bg-navy/10";

/** How many screen pixels a ground distance covers at this latitude and zoom. */
export function metresToPixels(metres: number, latitude: number, zoom: number): number {
  const metresPerPixel =
    (EARTH_CIRCUMFERENCE_METRES * Math.cos((latitude * Math.PI) / 180)) / (WORLD_SIZE_PX_AT_ZOOM_ZERO * 2 ** zoom);
  return metres / metresPerPixel;
}

/**
 * Draw (or remove) the accuracy circle inside the device marker. With no accuracy there is no
 * circle: it is never drawn from a guess.
 */
export function updateAccuracyRing(
  marker: HTMLElement,
  accuracyM: number | null | undefined,
  latitude: number,
  zoom: number,
): void {
  let ring = marker.querySelector<HTMLElement>(`[${RING_ATTRIBUTE}]`);
  if (accuracyM === null || accuracyM === undefined || accuracyM <= 0) {
    ring?.remove();
    return;
  }
  if (!ring) {
    ring = document.createElement("div");
    ring.setAttribute(RING_ATTRIBUTE, "true");
    ring.setAttribute("aria-hidden", "true");
    ring.className = RING_CLASS;
    marker.prepend(ring);
  }
  const diameterPx = Math.max(metresToPixels(accuracyM, latitude, zoom) * 2, 1);
  ring.style.width = `${diameterPx}px`;
  ring.style.height = `${diameterPx}px`;
}
