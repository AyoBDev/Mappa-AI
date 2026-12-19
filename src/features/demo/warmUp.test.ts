import { describe, expect, it, vi } from "vitest";
import type { InferenceResult } from "@/lib/schemas";
import { makeInferenceResult } from "@/test/fakeVision";
import { runWarmUp, type WarmUpDeps } from "./warmUp";

const PHOTO_BLOB = new Blob(["jpeg"], { type: "image/jpeg" });

function deps(overrides: Partial<WarmUpDeps> = {}): WarmUpDeps {
  return {
    listPhotos: vi.fn(async () => ["images 1.jpeg", "images 2.jpeg"]),
    fetchPhoto: vi.fn(async () => PHOTO_BLOB),
    infer: vi.fn(async (): Promise<InferenceResult | "busy"> => makeInferenceResult({ inferenceMs: 1190, computeDevice: "mps" })),
    now: () => "2026-12-18T10:00:00.000Z",
    ...overrides,
  };
}

describe("runWarmUp", () => {
  it("sends the first demo photo to the model and reports the time and device", async () => {
    const warm = deps();

    const outcome = await runWarmUp(warm);

    expect(warm.fetchPhoto).toHaveBeenCalledWith("images 1.jpeg");
    expect(warm.infer).toHaveBeenCalledWith(PHOTO_BLOB, {
      captureSessionId: null,
      frameTimestamp: "2026-12-18T10:00:00.000Z",
      domainPackId: "government",
    });
    expect(outcome).toEqual({ state: "done", inferenceMs: 1190, device: "mps" });
  });

  it("fails plainly when there are no photos", async () => {
    const outcome = await runWarmUp(deps({ listPhotos: vi.fn(async () => []) }));
    expect(outcome).toEqual({ state: "failed", message: "No photos in public/demo/photos" });
  });

  it("fails plainly when the photo cannot be read", async () => {
    const outcome = await runWarmUp(
      deps({
        fetchPhoto: vi.fn(async () => {
          throw new Error("404");
        }),
      }),
    );
    expect(outcome).toEqual({ state: "failed", message: "Could not read images 1.jpeg" });
  });

  it("fails when the model reports an error on the frame", async () => {
    const outcome = await runWarmUp(deps({ infer: vi.fn(async () => makeInferenceResult({ status: "error" })) }));
    expect(outcome.state).toBe("failed");
  });

  it("fails when the model is busy", async () => {
    const outcome = await runWarmUp(deps({ infer: vi.fn(async () => "busy" as const) }));
    expect(outcome).toEqual({ state: "failed", message: "The model is busy. Try again in a moment." });
  });

  it("fails with the server's words when the request is refused", async () => {
    const outcome = await runWarmUp(
      deps({
        infer: vi.fn(async () => {
          throw new Error("The model is still loading.");
        }),
      }),
    );
    expect(outcome).toEqual({ state: "failed", message: "The model is still loading." });
  });
});
