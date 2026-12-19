import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { captureObservation, type CaptureTarget } from "./captureObservation";

const FRAME_TIMESTAMP = "2026-12-18T10:00:03.250Z";

function target(overrides: Partial<CaptureTarget> = {}): CaptureTarget {
  return {
    blob: new Blob(["the analysed frame"], { type: "image/jpeg" }),
    inferenceId: "inf-1",
    detectionId: "det-1",
    frameTimestamp: FRAME_TIMESTAMP,
    label: "possible pothole",
    ...overrides,
  };
}

function fetchReturning(status: number, body: unknown) {
  return vi.fn(async (_path: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));
}

function sentForm(fetchFn: ReturnType<typeof fetchReturning>): FormData {
  return (fetchFn.mock.calls[0][1] as RequestInit).body as FormData;
}

describe("captureObservation", () => {
  it("posts the analysed frame itself, not a new picture, to /api/observations", async () => {
    const fetchFn = fetchReturning(200, { id: "obs-1", reviewState: "needs_review" });
    const analysed = target();

    await captureObservation(analysed, { captureSessionId: "s-1" }, fetchFn);

    expect(fetchFn.mock.calls[0][0]).toBe("/api/observations");
    expect((fetchFn.mock.calls[0][1] as RequestInit).method).toBe("POST");
    const sent = sentForm(fetchFn).get("frame") as File;
    expect(await sent.text()).toBe("the analysed frame");
    expect(sent.type).toBe("image/jpeg");
  });

  it("sends the frame timestamp as observedAt, with the inference, detection and session", async () => {
    const fetchFn = fetchReturning(200, { id: "obs-1", reviewState: "needs_review" });

    await captureObservation(target(), { captureSessionId: "s-1" }, fetchFn);

    const form = sentForm(fetchFn);
    expect(form.get("observedAt")).toBe(FRAME_TIMESTAMP);
    expect(form.get("inferenceId")).toBe("inf-1");
    expect(form.get("detectionId")).toBe("det-1");
    expect(form.get("captureSessionId")).toBe("s-1");
  });

  it("returns the id and the needs_review state the server confirmed", async () => {
    const fetchFn = fetchReturning(200, { id: "obs-9", reviewState: "needs_review" });

    await expect(captureObservation(target(), { captureSessionId: "s-1" }, fetchFn)).resolves.toEqual({
      id: "obs-9",
      reviewState: "needs_review",
    });
  });

  it("sends no detection for a whole-frame capture", async () => {
    const fetchFn = fetchReturning(200, { id: "obs-1", reviewState: "needs_review" });

    await captureObservation(target({ detectionId: null }), { captureSessionId: "s-1" }, fetchFn);

    expect(sentForm(fetchFn).has("detectionId")).toBe(false);
  });

  it("sends a manual location only when one was picked", async () => {
    const withLocation = fetchReturning(200, { id: "a", reviewState: "needs_review" });
    const without = fetchReturning(200, { id: "b", reviewState: "needs_review" });

    await captureObservation(
      target(),
      { captureSessionId: "s-1", manualLocation: { latitude: 8.5, longitude: 4.55 } },
      withLocation,
    );
    await captureObservation(target(), { captureSessionId: "s-1" }, without);

    expect(sentForm(withLocation).get("manualLat")).toBe("8.5");
    expect(sentForm(withLocation).get("manualLon")).toBe("4.55");
    expect(sentForm(without).has("manualLat")).toBe(false);
    expect(sentForm(without).has("manualLon")).toBe(false);
  });

  it("throws the server's reason when it refuses", async () => {
    const fetchFn = fetchReturning(400, {
      error: { code: "invalid_inference", message: "That analysed frame does not belong to this capture session.", requestId: "r" },
    });

    await expect(captureObservation(target(), { captureSessionId: "s-1" }, fetchFn)).rejects.toMatchObject({
      name: "ApiError",
      code: "invalid_inference",
      message: "That analysed frame does not belong to this capture session.",
    });
  });

  it("throws a network error when the server cannot be reached", async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });

    await expect(captureObservation(target(), { captureSessionId: "s-1" }, fetchFn)).rejects.toBeInstanceOf(ApiError);
  });
});
