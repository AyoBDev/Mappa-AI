import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { InferenceResult } from "@/lib/schemas";
import { makeInferenceResult } from "@/test/fakeVision";
import { createFrameSampler, type EncodedFrame, type FrameSamplerOptions } from "./frameSampler";

const INTERVAL_MS = 1000;
const MAX_SIDE_PX = 640;

function encodedFrame(label: string): EncodedFrame {
  return { blob: new Blob([label], { type: "image/jpeg" }), width: 640, height: 360 };
}

/** An inference the test finishes by hand, so "in flight" is something it controls. */
function manualInfer() {
  const pending: Array<(value: InferenceResult | "busy") => void> = [];
  const rejections: Array<(reason: unknown) => void> = [];
  const infer = vi.fn(
    () =>
      new Promise<InferenceResult | "busy">((resolve, reject) => {
        pending.push(resolve);
        rejections.push(reject);
      }),
  );
  return {
    infer,
    finish: async (value: InferenceResult | "busy" = makeInferenceResult()) => {
      pending.shift()?.(value);
      await vi.advanceTimersByTimeAsync(0);
    },
    fail: async (reason: unknown) => {
      rejections.shift()?.(reason);
      await vi.advanceTimersByTimeAsync(0);
    },
  };
}

function setup(overrides: Partial<FrameSamplerOptions> = {}) {
  const inference = manualInfer();
  let frameNumber = 0;
  const options: FrameSamplerOptions = {
    getFrameElement: () => document.createElement("video"),
    intervalMs: INTERVAL_MS,
    maxSidePx: MAX_SIDE_PX,
    encodeFrame: vi.fn(async () => encodedFrame(`frame-${++frameNumber}`)),
    infer: inference.infer,
    onResult: vi.fn(),
    onSkip: vi.fn(),
    onError: vi.fn(),
    ...overrides,
  };
  return { sampler: createFrameSampler(options), options, inference };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createFrameSampler", () => {
  it("analyses a frame at each interval", async () => {
    const { sampler, inference } = setup();
    sampler.start();

    await vi.advanceTimersByTimeAsync(INTERVAL_MS);
    await inference.finish();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);

    expect(inference.infer).toHaveBeenCalledTimes(2);
    sampler.stop();
  });

  it("analyses a frame at once when asked, without waiting for the interval", async () => {
    const { sampler, inference } = setup();
    sampler.start();

    sampler.sampleNow();
    await vi.advanceTimersByTimeAsync(0);

    expect(inference.infer).toHaveBeenCalledTimes(1);
    sampler.stop();
  });

  it("ignores an immediate request while a frame is already being analysed", async () => {
    const { sampler, inference } = setup();
    sampler.start();
    sampler.sampleNow();
    await vi.advanceTimersByTimeAsync(0);

    sampler.sampleNow();
    await vi.advanceTimersByTimeAsync(0);

    expect(inference.infer).toHaveBeenCalledTimes(1);
    sampler.stop();
  });

  it("ignores an immediate request when it is not running", async () => {
    const { sampler, inference } = setup();

    sampler.sampleNow();
    await vi.advanceTimersByTimeAsync(0);

    expect(inference.infer).not.toHaveBeenCalled();
  });

  it("does nothing before start()", async () => {
    const { inference } = setup();

    await vi.advanceTimersByTimeAsync(INTERVAL_MS * 3);

    expect(inference.infer).not.toHaveBeenCalled();
  });

  // Founder decision (18 Dec 2026), replacing the old fixed-interval rule ("skip a tick while one
  // is in flight"): send the next frame as soon as the previous result returns, but never sooner
  // than one interval after the previous send, and never with two requests in flight.
  it("never has two requests in flight", async () => {
    const { sampler, inference } = setup();
    sampler.start();

    await vi.advanceTimersByTimeAsync(INTERVAL_MS * 10);

    expect(inference.infer).toHaveBeenCalledTimes(1);
    sampler.stop();
  });

  it("sends the next frame the moment a slow result returns", async () => {
    const { sampler, inference } = setup();
    sampler.start();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS); // first send
    await vi.advanceTimersByTimeAsync(1300); // slow response, longer than the interval

    await inference.finish();

    expect(inference.infer).toHaveBeenCalledTimes(2);
    sampler.stop();
  });

  it("waits until one interval after the previous send when the result comes back fast", async () => {
    const { sampler, inference } = setup();
    sampler.start();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS); // first send
    await vi.advanceTimersByTimeAsync(300); // fast response

    await inference.finish();
    expect(inference.infer).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(INTERVAL_MS - 300 - 1);
    expect(inference.infer).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(inference.infer).toHaveBeenCalledTimes(2);
    sampler.stop();
  });

  it("passes the exact blob it sent to onResult, with the frame size and timestamp", async () => {
    const { sampler, options, inference } = setup();
    sampler.start();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);
    const sentBlob = (inference.infer.mock.calls[0] as unknown as [Blob])[0];
    const result = makeInferenceResult();

    await inference.finish(result);

    const delivered = (options.onResult as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(delivered.blob).toBe(sentBlob);
    expect(delivered.result).toBe(result);
    expect(delivered.width).toBe(640);
    expect(delivered.height).toBe(360);
    expect(delivered.frameTimestamp).toBe(new Date(Date.now()).toISOString());
    sampler.stop();
  });

  it("sends the frame timestamp that it later reports", async () => {
    const { sampler, options, inference } = setup();
    sampler.start();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);
    const sentTimestamp = (inference.infer.mock.calls[0] as unknown[])[1] as { frameTimestamp: string };
    await vi.advanceTimersByTimeAsync(400);

    await inference.finish();

    const delivered = (options.onResult as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(delivered.frameTimestamp).toBe(sentTimestamp.frameTimestamp);
    sampler.stop();
  });

  it("counts a busy server as a skip, not an error", async () => {
    const { sampler, options, inference } = setup();
    sampler.start();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);

    await inference.finish("busy");

    expect(options.onSkip).toHaveBeenCalledWith("busy");
    expect(options.onError).not.toHaveBeenCalled();
    expect(options.onResult).not.toHaveBeenCalled();
    sampler.stop();
  });

  it("reports a failed request as an error and keeps sampling", async () => {
    const { sampler, options, inference } = setup();
    sampler.start();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);
    const failure = new Error("server down");

    await inference.fail(failure);
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);

    expect(options.onError).toHaveBeenCalledWith(failure);
    expect(inference.infer).toHaveBeenCalledTimes(2);
    sampler.stop();
  });

  it("skips a tick when the video has no frame yet", async () => {
    const { sampler, options, inference } = setup({ encodeFrame: vi.fn(async () => null) });
    sampler.start();

    await vi.advanceTimersByTimeAsync(INTERVAL_MS);

    expect(options.onSkip).toHaveBeenCalledWith("no_frame");
    expect(inference.infer).not.toHaveBeenCalled();
    sampler.stop();
  });

  it("skips a tick when there is no frame element at all", async () => {
    const { sampler, options, inference } = setup({ getFrameElement: () => null });
    sampler.start();

    await vi.advanceTimersByTimeAsync(INTERVAL_MS);

    expect(options.onSkip).toHaveBeenCalledWith("no_frame");
    expect(inference.infer).not.toHaveBeenCalled();
    sampler.stop();
  });

  it("stops ticking after stop()", async () => {
    const { sampler, inference } = setup();
    sampler.start();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);
    await inference.finish();

    sampler.stop();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS * 5);

    expect(inference.infer).toHaveBeenCalledTimes(1);
  });

  it("drops a result that arrives after stop()", async () => {
    const { sampler, options, inference } = setup();
    sampler.start();
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);

    sampler.stop();
    await inference.finish();

    expect(options.onResult).not.toHaveBeenCalled();
  });

  it("hands the configured maximum side to the encoder", async () => {
    const { sampler, options } = setup();
    sampler.start();

    await vi.advanceTimersByTimeAsync(INTERVAL_MS);

    expect(options.encodeFrame).toHaveBeenCalledWith(expect.anything(), MAX_SIDE_PX);
    sampler.stop();
  });
});
