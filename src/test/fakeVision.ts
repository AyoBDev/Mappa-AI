import type { Detection, InferenceResult } from "@/lib/schemas";

export function makeDetection(overrides: Partial<Detection> = {}): Detection {
  return {
    detectionId: "det-1",
    label: "pothole",
    classKey: "pothole",
    score: 0.42,
    bbox: { x: 0.25, y: 0.25, width: 0.5, height: 0.5 },
    limitations: [],
    ...overrides,
  };
}

export function makeInferenceResult(overrides: Partial<InferenceResult> = {}): InferenceResult {
  const detections = overrides.detections ?? [makeDetection()];
  return {
    inferenceId: "inf-1",
    captureSessionId: "session-1",
    frameTimestamp: "2026-12-18T10:00:00.000Z",
    model: { provider: "grounding_dino", name: "grounding-dino-tiny", version: "transformers-5.27.1" },
    computeDevice: "mps",
    promptSetId: "government",
    promptSetVersion: "1.1.0",
    inferenceMs: 640,
    status: detections.length ? "completed" : "empty",
    detections,
    ...overrides,
  };
}
