/** Live-only calls for capture sessions: pairing, status, end and telemetry. */
import { apiFetch, apiSend, jsonInit, type FetchFn } from "@/lib/api";
import {
  captureSessionCreatedSchema,
  captureSessionStatusSchema,
  pairResultSchema,
  type CaptureSessionCreated,
  type CaptureSessionStatus,
  type PairResult,
} from "@/lib/schemas";

const SESSIONS_PATH = "/api/capture-sessions";
const PHONE_SECRET_HEADER = "X-Phone-Secret";

/** A phone joins with the token from the QR link, or the six-digit code typed on /pair. */
export type PairCredential = { token: string } | { code: string };

export interface TelemetryPayload {
  capturedAt?: string;
  latitude: number;
  longitude: number;
  accuracyM?: number;
  headingDeg?: number;
}

const defaultFetch: FetchFn = (...args) => fetch(...args);

export function createCaptureSession(fetchFn: FetchFn = defaultFetch): Promise<CaptureSessionCreated> {
  return apiFetch(fetchFn, SESSIONS_PATH, captureSessionCreatedSchema, { method: "POST" });
}

/** A running session for the prerecorded demo clip: there is no phone to pair. */
export function createPrerecordedSession(fetchFn: FetchFn = defaultFetch): Promise<CaptureSessionStatus> {
  return apiFetch(fetchFn, `${SESSIONS_PATH}/prerecorded`, captureSessionStatusSchema, { method: "POST" });
}

export function getCaptureSession(sessionId: string, fetchFn: FetchFn = defaultFetch): Promise<CaptureSessionStatus> {
  return apiFetch(fetchFn, `${SESSIONS_PATH}/${encodeURIComponent(sessionId)}`, captureSessionStatusSchema);
}

export function endCaptureSession(sessionId: string, fetchFn: FetchFn = defaultFetch): Promise<CaptureSessionStatus> {
  return apiFetch(fetchFn, `${SESSIONS_PATH}/${encodeURIComponent(sessionId)}/end`, captureSessionStatusSchema, {
    method: "POST",
  });
}

export function pairPhone(
  credential: PairCredential,
  deviceLabel: string,
  fetchFn: FetchFn = defaultFetch,
): Promise<PairResult> {
  return apiFetch(fetchFn, `${SESSIONS_PATH}/pair`, pairResultSchema, jsonInit("POST", { ...credential, deviceLabel }));
}

export function sendTelemetry(
  sessionId: string,
  phoneSecret: string,
  point: TelemetryPayload,
  fetchFn: FetchFn = defaultFetch,
): Promise<void> {
  return apiSend(fetchFn, `${SESSIONS_PATH}/${encodeURIComponent(sessionId)}/telemetry`, {
    method: "POST",
    headers: { "Content-Type": "application/json", [PHONE_SECRET_HEADER]: phoneSecret },
    body: JSON.stringify(point),
  });
}
