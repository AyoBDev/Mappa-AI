import { ApiError, apiFetch, type FetchFn } from "@/lib/api";
import { inferenceResultSchema, type InferenceResult } from "@/lib/schemas";

const INFER_PATH = "/api/vision/infer-frame";
const BUSY_STATUS = 429;
const FRAME_FILE_NAME = "frame.jpg";

export interface InferRequest {
  captureSessionId: string | null;
  frameTimestamp: string;
  domainPackId: string;
}

const defaultFetch: FetchFn = (...args) => fetch(...args);

/** Sends one frame to the model. "busy" means the server was still working on another frame. */
export async function inferFrame(
  frame: Blob,
  request: InferRequest,
  fetchFn: FetchFn = defaultFetch,
): Promise<InferenceResult | "busy"> {
  const form = new FormData();
  form.append("frame", frame, FRAME_FILE_NAME);
  if (request.captureSessionId) form.append("captureSessionId", request.captureSessionId);
  form.append("frameTimestamp", request.frameTimestamp);
  form.append("domainPackId", request.domainPackId);
  try {
    return await apiFetch(fetchFn, INFER_PATH, inferenceResultSchema, { method: "POST", body: form });
  } catch (error) {
    if (error instanceof ApiError && error.status === BUSY_STATUS) return "busy";
    throw error;
  }
}
