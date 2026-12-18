import { describe, expect, it, vi } from "vitest";
import { ApiError, ResponseValidationError } from "@/lib/api";
import { makeInferenceResult } from "@/test/fakeVision";
import { inferFrame } from "./inferClient";

const FRAME = new Blob(["jpeg-bytes"], { type: "image/jpeg" });
const REQUEST = { captureSessionId: "session-1", frameTimestamp: "2026-12-18T10:00:00.000Z", domainPackId: "government" };

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("inferFrame", () => {
  it("posts the frame and its details as a multipart form", async () => {
    const fetchFn = vi.fn(async () => jsonResponse(200, makeInferenceResult()));

    await inferFrame(FRAME, REQUEST, fetchFn);

    const [path, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(path).toBe("/api/vision/infer-frame");
    expect(init.method).toBe("POST");
    const form = init.body as FormData;
    expect(form.get("frame")).toBeInstanceOf(Blob);
    expect(form.get("captureSessionId")).toBe("session-1");
    expect(form.get("frameTimestamp")).toBe("2026-12-18T10:00:00.000Z");
    expect(form.get("domainPackId")).toBe("government");
  });

  it("leaves out the session id when there is none", async () => {
    const fetchFn = vi.fn(async () => jsonResponse(200, makeInferenceResult()));

    await inferFrame(FRAME, { ...REQUEST, captureSessionId: null }, fetchFn);

    const form = (fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body as FormData;
    expect(form.has("captureSessionId")).toBe(false);
  });

  it("returns the parsed result on 200", async () => {
    const result = makeInferenceResult({ inferenceMs: 812 });
    const fetchFn = vi.fn(async () => jsonResponse(200, result));

    const parsed = await inferFrame(FRAME, REQUEST, fetchFn);

    expect(parsed).toMatchObject({ inferenceId: "inf-1", inferenceMs: 812, computeDevice: "mps" });
    expect(parsed).not.toBe("busy");
    if (parsed !== "busy") expect(parsed.detections[0].bbox).toEqual({ x: 0.25, y: 0.25, width: 0.5, height: 0.5 });
  });

  it("returns busy on 429", async () => {
    const fetchFn = vi.fn(async () =>
      jsonResponse(429, { error: { code: "busy", message: "Skip this one.", requestId: "r1" } }),
    );

    expect(await inferFrame(FRAME, REQUEST, fetchFn)).toBe("busy");
  });

  it("throws a typed error for a body that is not an inference result", async () => {
    const fetchFn = vi.fn(async () => jsonResponse(200, { unexpected: true }));

    await expect(inferFrame(FRAME, REQUEST, fetchFn)).rejects.toBeInstanceOf(ResponseValidationError);
  });

  it("throws the server's error, with its code, for a model that is still loading", async () => {
    const fetchFn = vi.fn(async () =>
      jsonResponse(503, { error: { code: "model_loading", message: "The vision model is still loading.", requestId: "r2" } }),
    );

    await expect(inferFrame(FRAME, REQUEST, fetchFn)).rejects.toMatchObject({ code: "model_loading", status: 503 });
  });

  it("throws a network error when the server cannot be reached", async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });

    const error = await inferFrame(FRAME, REQUEST, fetchFn).catch((failure: unknown) => failure);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: "network_error" });
  });
});
