import { z } from "zod";
import { apiFetch, type FetchFn } from "@/lib/api";
import { reviewStateSchema } from "@/lib/schemas";

const OBSERVATIONS_PATH = "/api/observations";
const FRAME_FILE_NAME = "frame.jpg";

const createdObservationSchema = z.object({ id: z.string(), reviewState: reviewStateSchema });
export type CreatedObservation = z.infer<typeof createdObservationSchema>;

/** A frame the model analysed, and which of its detections the operator chose (null = whole frame). */
export interface CaptureTarget {
  /** The exact JPEG that was sent to the model. Never a new grab from the live video. */
  blob: Blob;
  inferenceId: string;
  detectionId: string | null;
  frameTimestamp: string;
  label: string;
}

export interface ManualLocation {
  latitude: number;
  longitude: number;
}

export interface CaptureContext {
  captureSessionId: string;
  manualLocation?: ManualLocation;
  note?: string;
}

const defaultFetch: FetchFn = (...args) => fetch(...args);

/** Asks the server to save the analysed frame as an observation. Resolves only once the server confirmed. */
export function captureObservation(
  target: CaptureTarget,
  context: CaptureContext,
  fetchFn: FetchFn = defaultFetch,
): Promise<CreatedObservation> {
  const form = new FormData();
  form.append("frame", target.blob, FRAME_FILE_NAME);
  form.append("inferenceId", target.inferenceId);
  form.append("captureSessionId", context.captureSessionId);
  form.append("observedAt", target.frameTimestamp);
  if (target.detectionId) form.append("detectionId", target.detectionId);
  if (context.note) form.append("note", context.note);
  if (context.manualLocation) {
    form.append("manualLat", String(context.manualLocation.latitude));
    form.append("manualLon", String(context.manualLocation.longitude));
  }
  return apiFetch(fetchFn, OBSERVATIONS_PATH, createdObservationSchema, { method: "POST", body: form });
}
