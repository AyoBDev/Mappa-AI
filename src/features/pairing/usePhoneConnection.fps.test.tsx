import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CaptureSessionStatus } from "@/lib/schemas";
import { FakeVideoSource } from "@/test/fakeVideoSource";
import { usePhoneConnection, type PhoneConnectionDeps } from "./usePhoneConnection";

const NOW = Date.parse("2026-12-18T10:00:00Z");
const clipStatus: CaptureSessionStatus = {
  sessionId: "clip-1",
  status: "paired",
  transport: "prerecorded",
  deviceLabel: "Prerecorded clip",
  createdAt: new Date(NOW).toISOString(),
  startedAt: new Date(NOW).toISOString(),
  endedAt: null,
  lastTelemetry: null,
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe("usePhoneConnection frame rate", () => {
  it("reports the measured frame rate of the running source, and none before frames arrive", async () => {
    const clip = new FakeVideoSource("prerecorded");
    const deps: PhoneConnectionDeps = {
      createSession: vi.fn(),
      getSession: vi.fn(async () => clipStatus),
      endSession: vi.fn(async () => clipStatus),
      createViewerSource: vi.fn(() => new FakeVideoSource()),
      nowMs: () => Date.now(),
      isClipAvailable: vi.fn(async () => true),
      createClipSession: vi.fn(async () => clipStatus),
      createClipSource: vi.fn(() => clip),
    };
    const { result } = renderHook(() => usePhoneConnection(deps));
    await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    expect(result.current.framesPerSecond).toBeNull();

    act(() => result.current.startClip());
    await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    clip.setStatus("connected");
    for (let index = 0; index < 6; index += 1) {
      clip.frame();
      await act(async () => void (await vi.advanceTimersByTimeAsync(200)));
    }
    expect(result.current.framesPerSecond).toBe(4);
  });
});
