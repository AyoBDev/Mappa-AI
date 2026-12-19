import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CaptureSessionStatus } from "@/lib/schemas";
import { FakeVideoSource } from "@/test/fakeVideoSource";
import { usePhoneConnection, type PhoneConnectionDeps } from "./usePhoneConnection";

const CLIP_SESSION_ID = "clip-1";
const NOW = Date.parse("2026-12-18T10:00:00Z");

function clipSessionStatus(status: CaptureSessionStatus["status"] = "paired"): CaptureSessionStatus {
  return {
    sessionId: CLIP_SESSION_ID,
    status,
    transport: "prerecorded",
    deviceLabel: "Prerecorded clip",
    createdAt: new Date(NOW).toISOString(),
    startedAt: new Date(NOW).toISOString(),
    endedAt: null,
    lastTelemetry: null,
  };
}

function setup(overrides: Partial<PhoneConnectionDeps> = {}) {
  const clipSource = new FakeVideoSource("prerecorded");
  const memorySave = vi.fn();
  const deps: PhoneConnectionDeps = {
    createSession: vi.fn(),
    getSession: vi.fn(async () => clipSessionStatus()),
    endSession: vi.fn(async () => clipSessionStatus("ended")),
    createViewerSource: vi.fn(() => new FakeVideoSource()),
    nowMs: () => Date.now(),
    sessionMemory: { load: () => null, save: memorySave, clear: vi.fn() },
    isClipAvailable: vi.fn(async () => true),
    createClipSession: vi.fn(async () => clipSessionStatus()),
    createClipSource: vi.fn(() => clipSource),
    ...overrides,
  };
  const hook = renderHook(() => usePhoneConnection(deps));
  const pass = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  return { ...hook, deps, clipSource, memorySave, pass };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe("is the clip available", () => {
  it("is unknown until the check answers, then true", async () => {
    const { result, pass } = setup();
    expect(result.current.clipAvailable).toBeNull();
    await pass(0);
    expect(result.current.clipAvailable).toBe(true);
  });

  it("is false when the clip is missing", async () => {
    const { result, pass } = setup({ isClipAvailable: vi.fn(async () => false) });
    await pass(0);
    expect(result.current.clipAvailable).toBe(false);
  });

  it("is false when this app has no clip support at all", async () => {
    const { result, pass } = setup({ isClipAvailable: undefined, createClipSession: undefined, createClipSource: undefined });
    await pass(0);
    expect(result.current.clipAvailable).toBe(false);
  });
});

describe("starting the prerecorded clip", () => {
  it("creates a prerecorded session and shows the clip as the connected source", async () => {
    const { result, deps, clipSource, pass } = setup();
    await pass(0);

    act(() => result.current.startClip());
    await pass(0);

    expect(deps.createClipSession).toHaveBeenCalledOnce();
    expect(deps.createSession).not.toHaveBeenCalled();
    expect(result.current.phase).toBe("connected");
    expect(result.current.sessionId).toBe(CLIP_SESSION_ID);
    expect(result.current.source).toBe(clipSource);
    expect(result.current.status?.transport).toBe("prerecorded");
    expect(clipSource.start).toHaveBeenCalledOnce();
  });

  it("does not remember the clip session, so a reload never tries to rejoin it as a phone", async () => {
    const { result, memorySave, pass } = setup();
    act(() => result.current.startClip());
    await pass(0);

    expect(memorySave).not.toHaveBeenCalled();
  });

  it("says CLIP PLAYING, not LIVE, once the clip's frames arrive", async () => {
    const { result, clipSource, pass } = setup();
    act(() => result.current.startClip());
    await pass(0);
    clipSource.setStatus("connected");
    clipSource.frame();

    expect(result.current.framesAreFresh).toBe(true);
    expect(result.current.pill).toBe("clip_playing");
  });

  it("keeps the clip running through the session poll", async () => {
    const { result, clipSource, pass } = setup();
    act(() => result.current.startClip());
    await pass(0);

    await pass(6_000);

    expect(result.current.phase).toBe("connected");
    expect(clipSource.stop).not.toHaveBeenCalled();
  });

  it("stop ends the session and stops the clip", async () => {
    const { result, deps, clipSource, pass } = setup();
    act(() => result.current.startClip());
    await pass(0);

    act(() => result.current.stop());
    await pass(0);

    expect(deps.endSession).toHaveBeenCalledWith(CLIP_SESSION_ID);
    expect(clipSource.stop).toHaveBeenCalled();
    expect(result.current.phase).toBe("idle");
    expect(result.current.sessionId).toBeNull();
  });

  it("shows the server's problem when the session cannot be created", async () => {
    const { result, pass } = setup({ createClipSession: vi.fn(async () => Promise.reject(new Error("boom"))) });
    act(() => result.current.startClip());
    await pass(0);

    expect(result.current.phase).toBe("error");
    expect(result.current.error).toBe("Could not start the prerecorded clip.");
    expect(result.current.source).toBeNull();
  });

  it("ends a pairing session that was still waiting for a phone", async () => {
    const created = {
      sessionId: "waiting-1",
      pairingUrl: "https://192.168.0.10:5173/capture/tok",
      pairingCode: "123456",
      expiresAt: new Date(NOW + 600_000).toISOString(),
    };
    const { result, deps, pass } = setup({ createSession: vi.fn(async () => created) });
    act(() => result.current.connect());
    await pass(0);
    expect(result.current.phase).toBe("waiting");

    act(() => result.current.startClip());
    await pass(0);

    expect(deps.endSession).toHaveBeenCalledWith("waiting-1");
    expect(result.current.sessionId).toBe(CLIP_SESSION_ID);
  });
});
