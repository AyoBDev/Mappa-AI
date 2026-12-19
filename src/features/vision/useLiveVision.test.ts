import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import type { HealthResponse, InferenceResult } from "@/lib/schemas";
import { FakeVideoSource } from "@/test/fakeVideoSource";
import { makeDetection, makeInferenceResult } from "@/test/fakeVision";
import { MAX_TIMELINE_EVENTS, useLiveVision, type LiveVisionDeps, type LiveVisionOptions } from "./useLiveVision";

const INTERVAL_MS = 1000;
const HEALTH_INTERVAL_MS = 5000;

function health(status: HealthResponse["vision"]["status"], reason?: string): HealthResponse {
  return {
    db: "ok",
    vision: { status, model: "grounding-dino-tiny", device: "mps", ...(reason && { reason }) },
    publicAppUrl: "",
    lanIp: null,
    certCoversLanIp: false,
    mapMode: "offline",
  };
}

const NETWORK_ERROR = new ApiError("network_error", "Could not reach the Mappa server.", 0);

function setup(overrides: Partial<LiveVisionDeps> = {}, options: Partial<LiveVisionOptions> = {}) {
  let urlNumber = 0;
  const deps: LiveVisionDeps = {
    inferFrame: vi.fn(async () => makeInferenceResult()),
    getHealth: vi.fn(async () => health("ready")),
    encodeFrame: vi.fn(async () => ({ blob: new Blob(["jpeg"], { type: "image/jpeg" }), width: 640, height: 360 })),
    createObjectUrl: vi.fn(() => `blob:frame-${++urlNumber}`),
    revokeObjectUrl: vi.fn(),
    nowMs: () => Date.now(),
    intervalMs: INTERVAL_MS,
    maxSidePx: 640,
    healthIntervalMs: HEALTH_INTERVAL_MS,
    ...overrides,
  };
  const source = new FakeVideoSource();
  const initial: LiveVisionOptions = {
    source,
    enabled: true,
    domainPackId: "government",
    captureSessionId: "session-1",
    hasLocation: true,
    deps,
    ...options,
  };
  const hook = renderHook((props: LiveVisionOptions) => useLiveVision(props), { initialProps: initial });
  return { ...hook, deps, source, initial };
}

async function tick(ms = INTERVAL_MS) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-18T10:00:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useLiveVision events and capture", () => {
  it("keeps the analysed frame itself on each event, so an old event can still be captured", async () => {
    const { result } = setup();

    await tick();

    expect(result.current.events[0].frameBlob).toBe(result.current.frame?.blob);
  });
});

describe("useLiveVision status", () => {
  it("is ready once the server says the model is ready", async () => {
    const { result } = setup({}, { enabled: false });
    await tick(0);

    expect(result.current.status).toBe("ready");
  });

  it("goes offline when the inference request fails, and back to ready on the next success", async () => {
    const inferFrame = vi
      .fn<LiveVisionDeps["inferFrame"]>()
      .mockRejectedValueOnce(NETWORK_ERROR)
      .mockResolvedValue(makeInferenceResult());
    const { result } = setup({ inferFrame });

    await tick();
    expect(result.current.status).toBe("offline");

    await tick();
    expect(result.current.status).toBe("ready");
  });

  it("is offline, with the reason, when the model failed to load", async () => {
    const getHealth = vi.fn(async () => health("error", "OSError: weights not found"));
    const { result } = setup({ getHealth }, { enabled: false });
    await tick(0);

    expect(result.current.status).toBe("offline");
    expect(result.current.reason).toBe("OSError: weights not found");
  });

  it("is offline when the health check cannot reach the server", async () => {
    const getHealth = vi.fn(async () => {
      throw NETWORK_ERROR;
    });
    const { result } = setup({ getHealth }, { enabled: false });
    await tick(0);

    expect(result.current.status).toBe("offline");
  });

  it("is loading while the model loads, and not configured when there is no model", async () => {
    const getHealth = vi.fn(async () => health("loading"));
    const { result } = setup({ getHealth }, { enabled: false });
    await tick(0);
    expect(result.current.status).toBe("loading");

    getHealth.mockResolvedValue(health("not_configured"));
    await tick(HEALTH_INTERVAL_MS);
    expect(result.current.status).toBe("not_configured");
  });

  it("checks the server's health every 5 seconds", async () => {
    const { deps } = setup({}, { enabled: false });
    await tick(0);
    expect(deps.getHealth).toHaveBeenCalledTimes(1);

    await tick(HEALTH_INTERVAL_MS * 2);

    expect(deps.getHealth).toHaveBeenCalledTimes(3);
  });

  it("recovers by itself when the server comes back", async () => {
    const getHealth = vi
      .fn<LiveVisionDeps["getHealth"]>()
      .mockRejectedValueOnce(NETWORK_ERROR)
      .mockResolvedValue(health("ready"));
    const { result } = setup({ getHealth }, { enabled: false });
    await tick(0);
    expect(result.current.status).toBe("offline");

    await tick(HEALTH_INTERVAL_MS);

    expect(result.current.status).toBe("ready");
  });

  it("shows an inference error when the model reports one", async () => {
    const inferFrame = vi.fn(async () => makeInferenceResult({ status: "error", detections: [] }));
    const { result } = setup({ inferFrame });

    await tick();

    expect(result.current.status).toBe("error");
  });

  it("is loading when the server says the model is still loading", async () => {
    const inferFrame = vi.fn(async () => {
      throw new ApiError("model_loading", "The vision model is still loading.", 503);
    });
    const { result } = setup({ inferFrame });

    await tick();

    expect(result.current.status).toBe("loading");
  });

  it("checks again when Retry is called", async () => {
    const getHealth = vi
      .fn<LiveVisionDeps["getHealth"]>()
      .mockRejectedValueOnce(NETWORK_ERROR)
      .mockResolvedValue(health("ready"));
    const { result } = setup({ getHealth }, { enabled: false });
    await tick(0);

    await act(async () => {
      result.current.retry();
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.status).toBe("ready");
  });
});

describe("useLiveVision analysis", () => {
  it("does not analyse anything while it is not enabled", async () => {
    const { deps } = setup({}, { enabled: false });

    await tick(INTERVAL_MS * 3);

    expect(deps.inferFrame).not.toHaveBeenCalled();
  });

  it("keeps the analysed frame, its result and the model's latency", async () => {
    const result = makeInferenceResult({ inferenceMs: 812 });
    const { result: hook } = setup({ inferFrame: vi.fn(async () => result) });

    await tick();

    expect(hook.current.frame?.result).toBe(result);
    expect(hook.current.frame?.objectUrl).toBe("blob:frame-1");
    expect(hook.current.frame?.width).toBe(640);
    expect(hook.current.latencyMs).toBe(812);
  });

  it("analyses a frame straight away when analyseNow is called", async () => {
    const { result: hook, deps } = setup();

    act(() => hook.current.analyseNow());
    await tick(0);

    expect(deps.inferFrame).toHaveBeenCalledTimes(1);
    expect(hook.current.frame).not.toBeNull();
  });

  it("sends the active domain and the session id with each frame", async () => {
    const { deps } = setup();

    await tick();

    expect(deps.inferFrame).toHaveBeenCalledWith(
      expect.any(Blob),
      expect.objectContaining({ domainPackId: "government", captureSessionId: "session-1" }),
    );
  });

  it("uses a newly chosen domain from the next frame on, and leaves the earlier result alone", async () => {
    const governmentResult = makeInferenceResult({ promptSetId: "government" });
    const inferFrame = vi.fn<LiveVisionDeps["inferFrame"]>(async (_blob, request) =>
      request.domainPackId === "government" ? governmentResult : makeInferenceResult({ promptSetId: "insurance" }),
    );
    const { result, rerender, initial } = setup({ inferFrame });
    await tick();

    rerender({ ...initial, domainPackId: "insurance" });
    expect(result.current.frame?.result).toBe(governmentResult);

    await tick();
    expect(inferFrame).toHaveBeenLastCalledWith(expect.any(Blob), expect.objectContaining({ domainPackId: "insurance" }));
    expect(result.current.frame?.result.promptSetId).toBe("insurance");
  });

  it("revokes the previous frame's object URL when a new frame arrives, and the last one on unmount", async () => {
    const { deps, unmount } = setup();

    await tick();
    expect(deps.revokeObjectUrl).not.toHaveBeenCalled();

    await tick();
    expect(deps.revokeObjectUrl).toHaveBeenCalledWith("blob:frame-1");

    unmount();
    expect(deps.revokeObjectUrl).toHaveBeenCalledWith("blob:frame-2");
  });

  it("stops analysing when it is disabled, for example when the stream goes quiet", async () => {
    const { deps, rerender, initial } = setup();
    await tick();

    rerender({ ...initial, enabled: false });
    await tick(INTERVAL_MS * 3);

    expect(deps.inferFrame).toHaveBeenCalledTimes(1);
  });

  it("never stops the video source", async () => {
    const { source } = setup({ inferFrame: vi.fn().mockRejectedValue(NETWORK_ERROR) });

    await tick(INTERVAL_MS * 3);

    expect(source.stop).not.toHaveBeenCalled();
  });
});

describe("useLiveVision timeline", () => {
  it("adds each detection as an event, newest first, with where and what found it", async () => {
    const results: InferenceResult[] = [
      makeInferenceResult({ detections: [makeDetection({ detectionId: "a", label: "pothole" })] }),
      makeInferenceResult({ detections: [makeDetection({ detectionId: "b", label: "cracked road", score: 0.51 })] }),
    ];
    const inferFrame = vi.fn(async () => results.shift() ?? makeInferenceResult({ detections: [] }));
    const { result } = setup({ inferFrame }, { hasLocation: false });

    await tick();
    await tick();

    expect(result.current.events.map((event) => event.label)).toEqual(["cracked road", "pothole"]);
    expect(result.current.events[0]).toMatchObject({ score: 0.51, hasLocation: false, modelName: "grounding-dino-tiny" });
  });

  it("adds nothing for a frame with no detections", async () => {
    const { result } = setup({ inferFrame: vi.fn(async () => makeInferenceResult({ detections: [] })) });

    await tick();

    expect(result.current.events).toEqual([]);
  });

  it("keeps at most 50 events in memory", async () => {
    let counter = 0;
    const inferFrame = vi.fn(async () =>
      makeInferenceResult({ detections: [makeDetection({ detectionId: `det-${++counter}` })] }),
    );
    const { result } = setup({ inferFrame });

    for (let index = 0; index < MAX_TIMELINE_EVENTS + 5; index += 1) await tick();

    expect(result.current.events).toHaveLength(MAX_TIMELINE_EVENTS);
    expect(result.current.events[0].detectionId).toBe(`det-${MAX_TIMELINE_EVENTS + 5}`);
  });
});
