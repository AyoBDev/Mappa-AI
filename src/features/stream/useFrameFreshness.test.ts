import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFrameFreshness } from "./useFrameFreshness";

/** A video element whose frame callback the test fires by hand. */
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
    video,
    /** One decoded frame arrives. */
    frame() {
      const callback = pending;
      pending = undefined;
      act(() => callback?.());
    },
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("useFrameFreshness", () => {
  it("is not fresh before any frame has arrived", () => {
    const { element } = fakeVideo();
    const { result } = renderHook(() => useFrameFreshness(element));
    expect(result.current).toBe(false);
  });

  it("is fresh right after a frame", () => {
    const camera = fakeVideo();
    const { result } = renderHook(() => useFrameFreshness(camera.element));
    camera.frame();
    expect(result.current).toBe(true);
  });

  it("stays fresh while the last frame is under 2 seconds old", () => {
    const camera = fakeVideo();
    const { result } = renderHook(() => useFrameFreshness(camera.element));
    camera.frame();
    act(() => vi.advanceTimersByTime(1_900));
    expect(result.current).toBe(true);
  });

  it("goes stale once the last frame is 2 seconds old", () => {
    const camera = fakeVideo();
    const { result } = renderHook(() => useFrameFreshness(camera.element));
    camera.frame();
    act(() => vi.advanceTimersByTime(2_100));
    expect(result.current).toBe(false);
  });

  it("becomes fresh again when frames resume", () => {
    const camera = fakeVideo();
    const { result } = renderHook(() => useFrameFreshness(camera.element));
    camera.frame();
    act(() => vi.advanceTimersByTime(3_000));
    expect(result.current).toBe(false);
    camera.frame();
    expect(result.current).toBe(true);
  });

  it("asks for the next frame after each one, so it keeps watching", () => {
    const camera = fakeVideo();
    renderHook(() => useFrameFreshness(camera.element));
    camera.frame();
    camera.frame();
    expect(camera.video.requestVideoFrameCallback).toHaveBeenCalledTimes(3);
  });

  it("is never fresh without an element", () => {
    const { result } = renderHook(() => useFrameFreshness(null));
    expect(result.current).toBe(false);
  });

  it("stops watching when the component unmounts", () => {
    const camera = fakeVideo();
    const { unmount } = renderHook(() => useFrameFreshness(camera.element));
    unmount();
    expect(camera.video.cancelVideoFrameCallback).toHaveBeenCalledWith(7);
  });
});
