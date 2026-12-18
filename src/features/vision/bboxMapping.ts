import type { BBox } from "@/lib/schemas";

export interface CanvasBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

function isUnitFraction(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}

/**
 * Turns a box in 0..1 frame fractions into pixels on a canvas that shows the frame with
 * `object-fit: contain`: the frame keeps its shape and is centred, with bars on the spare sides.
 * Throws RangeError for a box outside the frame, so a bad box is never drawn.
 */
export function mapBBoxToCanvas(
  bbox: BBox,
  frameWidth: number,
  frameHeight: number,
  canvasWidth: number,
  canvasHeight: number,
): CanvasBox {
  if (![bbox.x, bbox.y, bbox.width, bbox.height].every(isUnitFraction)) {
    throw new RangeError("A detection box must have every value between 0 and 1.");
  }
  if (frameWidth <= 0 || frameHeight <= 0 || canvasWidth <= 0 || canvasHeight <= 0) {
    throw new RangeError("The frame and the canvas must both have a size.");
  }
  const scale = Math.min(canvasWidth / frameWidth, canvasHeight / frameHeight);
  const contentWidth = frameWidth * scale;
  const contentHeight = frameHeight * scale;
  const offsetX = (canvasWidth - contentWidth) / 2;
  const offsetY = (canvasHeight - contentHeight) / 2;
  return {
    x: offsetX + bbox.x * contentWidth,
    y: offsetY + bbox.y * contentHeight,
    width: bbox.width * contentWidth,
    height: bbox.height * contentHeight,
  };
}
