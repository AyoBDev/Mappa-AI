/** Typed fetch wrapper. Also holds the live-only calls (health, demo reset) used by later blocks. */
import type { ZodType } from "zod";
import {
  demoResetResultSchema,
  errorBodySchema,
  healthSchema,
  type DemoResetResult,
  type HealthResponse,
} from "./schemas";

export const DEMO_RESET_CONFIRMATION = "RESET DEMO";
const NETWORK_ERROR_STATUS = 0;

/** The server answered with an error (or could not be reached). */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly requestId: string | null;

  constructor(code: string, message: string, status: number, requestId: string | null = null) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.requestId = requestId;
  }
}

/** The server answered 2xx but the body did not match the schema. */
export class ResponseValidationError extends Error {
  readonly path: string;
  readonly issues: string[];

  constructor(path: string, issues: string[]) {
    super(`Unexpected response from ${path}: ${issues.join("; ")}`);
    this.name = "ResponseValidationError";
    this.path = path;
    this.issues = issues;
  }
}

export type FetchFn = typeof fetch;

async function errorFrom(response: Response): Promise<ApiError> {
  const fallback = new ApiError(`http_${response.status}`, `Request failed (${response.status}).`, response.status);
  try {
    const parsed = errorBodySchema.safeParse(await response.json());
    if (!parsed.success) return fallback;
    const { code, message, requestId } = parsed.data.error;
    return new ApiError(code, message, response.status, requestId);
  } catch {
    return fallback;
  }
}

export async function apiFetch<T>(
  fetchFn: FetchFn,
  path: string,
  schema: ZodType<T>,
  init?: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetchFn(path, init);
  } catch {
    throw new ApiError("network_error", "Could not reach the Mappa server.", NETWORK_ERROR_STATUS);
  }
  if (!response.ok) throw await errorFrom(response);
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ResponseValidationError(path, ["response was not JSON"]);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
    throw new ResponseValidationError(path.split("?")[0], issues);
  }
  return parsed.data;
}

/** For routes that answer 204 with no body. Throws the same ApiError as apiFetch. */
export async function apiSend(fetchFn: FetchFn, path: string, init: RequestInit): Promise<void> {
  let response: Response;
  try {
    response = await fetchFn(path, init);
  } catch {
    throw new ApiError("network_error", "Could not reach the Mappa server.", NETWORK_ERROR_STATUS);
  }
  if (!response.ok) throw await errorFrom(response);
}

export function jsonInit(method: string, body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

export function getHealth(fetchFn: FetchFn = fetch): Promise<HealthResponse> {
  return apiFetch(fetchFn, "/api/health", healthSchema);
}

export function resetDemo(
  includeLiveCaptures: boolean,
  fetchFn: FetchFn = fetch,
): Promise<DemoResetResult> {
  return apiFetch(
    fetchFn,
    "/api/demo/reset",
    demoResetResultSchema,
    jsonInit("POST", { confirm: DEMO_RESET_CONFIRMATION, includeLiveCaptures }),
  );
}
