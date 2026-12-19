import type { InferRequest } from "@/features/vision/inferClient";
import type { InferenceResult } from "@/lib/schemas";

/** Where the warm-up photo comes from, and which pack's prompts it runs with. */
export const WARM_UP_DOMAIN_PACK_ID = "government";
export const NO_PHOTOS_MESSAGE = "No photos in public/demo/photos";
const BUSY_MESSAGE = "The model is busy. Try again in a moment.";
const MODEL_ERROR_MESSAGE = "The model could not analyse the photo.";

export type WarmUpState =
  | { state: "idle" }
  | { state: "running" }
  | { state: "done"; inferenceMs: number; device: string }
  | { state: "failed"; message: string };

export interface WarmUpDeps {
  listPhotos(): Promise<string[]>;
  fetchPhoto(name: string): Promise<Blob>;
  infer(frame: Blob, request: InferRequest): Promise<InferenceResult | "busy">;
  now(): string;
}

type WarmUpOutcome = Exclude<WarmUpState, { state: "idle" | "running" }>;

function failed(message: string): WarmUpOutcome {
  return { state: "failed", message };
}

/**
 * Sends the first demo photo through the real model once, so the first live frame is not the slow one.
 * Nothing is saved as an observation.
 */
export async function runWarmUp(deps: WarmUpDeps): Promise<WarmUpOutcome> {
  const [photoName] = await deps.listPhotos().catch(() => [] as string[]);
  if (!photoName) return failed(NO_PHOTOS_MESSAGE);

  let photo: Blob;
  try {
    photo = await deps.fetchPhoto(photoName);
  } catch {
    return failed(`Could not read ${photoName}`);
  }

  try {
    const result = await deps.infer(photo, {
      captureSessionId: null,
      frameTimestamp: deps.now(),
      domainPackId: WARM_UP_DOMAIN_PACK_ID,
    });
    if (result === "busy") return failed(BUSY_MESSAGE);
    if (result.status === "error") return failed(MODEL_ERROR_MESSAGE);
    return { state: "done", inferenceMs: result.inferenceMs, device: result.computeDevice };
  } catch (error) {
    return failed(error instanceof Error ? error.message : MODEL_ERROR_MESSAGE);
  }
}
