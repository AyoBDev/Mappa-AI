import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WHOLE_FRAME } from "@/features/live/captureTarget";
import type { AnalysedFrame } from "@/features/vision/useLiveVision";
import { makeDetection, makeInferenceResult } from "@/test/fakeVision";
import { useHeldFrame } from "./useHeldFrame";

function frameWith(inferenceId: string): AnalysedFrame {
  return {
    blob: new Blob([inferenceId]),
    objectUrl: `blob:${inferenceId}`,
    width: 640,
    height: 360,
    result: makeInferenceResult({ inferenceId, detections: [makeDetection({ detectionId: `${inferenceId}-det` })] }),
    analysedAt: 1_000,
  };
}

describe("useHeldFrame", () => {
  it("follows the newest analysed frame while nothing is selected, with the whole frame as the default choice", () => {
    const { result, rerender } = renderHook(({ latest }) => useHeldFrame(latest), { initialProps: { latest: frameWith("one") as AnalysedFrame | null } });
    expect(result.current.frame?.result.inferenceId).toBe("one");
    expect(result.current.selectedId).toBe(WHOLE_FRAME);
    expect(result.current.held).toBe(false);

    rerender({ latest: frameWith("two") });
    expect(result.current.frame?.result.inferenceId).toBe("two");
  });

  it("holds the frame the operator chose a detection on, so the saved evidence is the frame they saw", () => {
    const { result, rerender } = renderHook(({ latest }) => useHeldFrame(latest), { initialProps: { latest: frameWith("one") as AnalysedFrame | null } });
    act(() => result.current.select("one-det"));
    rerender({ latest: frameWith("two") });

    expect(result.current.held).toBe(true);
    expect(result.current.frame?.result.inferenceId).toBe("one");
    expect(result.current.selectedId).toBe("one-det");
  });

  it("holds the frame when the whole frame is chosen on purpose", () => {
    const { result, rerender } = renderHook(({ latest }) => useHeldFrame(latest), { initialProps: { latest: frameWith("one") as AnalysedFrame | null } });
    act(() => result.current.select(WHOLE_FRAME));
    rerender({ latest: frameWith("two") });
    expect(result.current.held).toBe(true);
    expect(result.current.frame?.result.inferenceId).toBe("one");
  });

  it("goes back to the newest frame, with nothing selected, when released", () => {
    const { result, rerender } = renderHook(({ latest }) => useHeldFrame(latest), { initialProps: { latest: frameWith("one") as AnalysedFrame | null } });
    act(() => result.current.select("one-det"));
    rerender({ latest: frameWith("two") });
    act(() => result.current.release());

    expect(result.current.held).toBe(false);
    expect(result.current.frame?.result.inferenceId).toBe("two");
    expect(result.current.selectedId).toBe(WHOLE_FRAME);
  });

  it("has no frame when nothing has been analysed", () => {
    const { result } = renderHook(() => useHeldFrame(null));
    expect(result.current.frame).toBeNull();
  });
});
