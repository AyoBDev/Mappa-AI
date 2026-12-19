import type { Detection } from "@/lib/schemas";

export const MAX_STRIP_ITEMS = 6;
const SCORE_DECIMALS = 2;

export interface StripItem {
  /** The detection id, used to select the box and the strip item together. */
  id: string;
  label: string;
  /** The model's own class name, shown as the card title. */
  classKey: string;
  /** `DET-1` is the best-scoring detection on the analysed frame. */
  name: string;
  scoreText: string;
}

export interface DetectionStrip {
  items: StripItem[];
  /** Detections beyond the six shown. */
  hiddenCount: number;
}

/** What the strip under the stage lists: the best six by model score, and how many more there are. */
export function buildDetectionStrip(detections: readonly Detection[]): DetectionStrip {
  const ranked = [...detections].sort((first, second) => second.score - first.score);
  const items = ranked.slice(0, MAX_STRIP_ITEMS).map((detection, index) => ({
    id: detection.detectionId,
    label: detection.label,
    classKey: detection.classKey,
    name: `DET-${index + 1}`,
    scoreText: `score ${detection.score.toFixed(SCORE_DECIMALS)}`,
  }));
  return { items, hiddenCount: Math.max(0, ranked.length - MAX_STRIP_ITEMS) };
}
