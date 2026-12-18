import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFrameStats } from "./useFrameFreshness";

function fakeVideo() {
  let pending: (() => void) | undefined;
  const video = {
    requestVideoFrameCallback: vi.fn((callback: () => void) => {
      pending = callback;
      return 7;
    }),
    cancelVideoFrameCallback: vi.fn(),
  };
  return {
    element: video as unknown as HTMLVideoElement,
    frame() {
      const callback = pending;
      pending = undefined;
      act(() => callback?.());
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(10_000);
});
afterEach(() => vi.useRealTimers());

describe("useFrameStats", () => {
  it("measures frames per second from frames that really arrived", () => {
    const camera = fakeVideo();
    const { result } = renderHook(() => useFrameStats(camera.element));
    // 6 frames, 200 ms apart, all inside the 1.5 s window: 4 fps.
    for (let index = 0; index < 6; index += 1) {
      camera.frame();
      act(() => vi.advanceTimersByTime(200));
    }
    expect(result.current.fresh).toBe(true);
    expect(result.current.framesPerSecond).toBe(4);
  });

  it("has no rate before frames arrive, and none once they stop", () => {
    const camera = fakeVideo();
    const { result } = renderHook(() => useFrameStats(camera.element));
    expect(result.current.framesPerSecond).toBeNull();
    camera.frame();
    camera.frame();
    act(() => vi.advanceTimersByTime(3_000));
    expect(result.current.fresh).toBe(false);
    expect(result.current.framesPerSecond).toBeNull();
  });

  it("has no rate without a video element", () => {
    const { result } = renderHook(() => useFrameStats(null));
    expect(result.current).toEqual({ fresh: false, framesPerSecond: null });
  });
});
