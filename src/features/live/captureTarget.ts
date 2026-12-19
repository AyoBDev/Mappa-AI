import type { CaptureTarget } from "@/features/observations/captureObservation";
import type { AnalysedFrame, TimelineEvent } from "@/features/vision/useLiveVision";

/** Selecting this means "the whole frame", not one detection. */
export const WHOLE_FRAME = "whole-frame";
export const WHOLE_FRAME_LABEL = "Whole frame";
const SCORE_DECIMALS = 2;

/** What would be saved for the stage selection: the analysed frame and one detection (or all of it). */
export function targetForSelection(frame: AnalysedFrame, selectedId: string): CaptureTarget | null {
  const { result } = frame;
  const base = { blob: frame.blob, inferenceId: result.inferenceId, frameTimestamp: result.frameTimestamp };
  if (selectedId === WHOLE_FRAME) return { ...base, detectionId: null, label: WHOLE_FRAME_LABEL };
  const detection = result.detections.find((candidate) => candidate.detectionId === selectedId);
  return detection ? { ...base, detectionId: detection.detectionId, label: detection.label } : null;
}

/** An older timeline row keeps the exact frame it came from, so it can still be saved. */
export function targetForEvent(event: TimelineEvent): CaptureTarget {
  return {
    blob: event.frameBlob,
    inferenceId: event.inferenceId,
    detectionId: event.detectionId,
    frameTimestamp: event.frameTimestamp,
    label: event.label,
  };
}

/** The badge on the save card: `possible pothole · 0.43`, or `Whole frame`. */
export function badgeTextFor(frame: AnalysedFrame | null, selectedId: string, event: TimelineEvent | null): string {
  if (event) return `${event.label} · ${event.score.toFixed(SCORE_DECIMALS)}`;
  const detection = frame?.result.detections.find((candidate) => candidate.detectionId === selectedId);
  return detection ? `${detection.label} · ${detection.score.toFixed(SCORE_DECIMALS)}` : WHOLE_FRAME_LABEL;
}
