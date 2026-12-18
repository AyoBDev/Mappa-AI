import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import type { CaptureTarget, CreatedObservation } from "./captureObservation";
import { useCaptureObservation } from "./useCaptureObservation";

const TARGET: CaptureTarget = {
  blob: new Blob(["jpeg"], { type: "image/jpeg" }),
  inferenceId: "inf-1",
  detectionId: "det-1",
  frameTimestamp: "2026-12-18T10:00:00.000Z",
  label: "possible pothole",
};
const CONTEXT = { captureSessionId: "s-1" };

function deferredCapture() {
  let resolve!: (value: CreatedObservation) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<CreatedObservation>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { capture: vi.fn(() => promise), resolve, reject };
}

describe("useCaptureObservation", () => {
  it("adds nothing until the server confirms", async () => {
    const pending = deferredCapture();
    const onSaved = vi.fn();
    const { result } = renderHook(() => useCaptureObservation({ capture: pending.capture, onSaved }));

    let saving!: Promise<boolean>;
    act(() => {
      saving = result.current.save(TARGET, CONTEXT);
    });

    expect(result.current.saving).toBe(true);
    expect(onSaved).not.toHaveBeenCalled();
    await act(async () => {
      pending.resolve({ id: "obs-1", reviewState: "needs_review" });
      await saving;
    });
    expect(onSaved).toHaveBeenCalledWith("obs-1");
    expect(result.current.saving).toBe(false);
  });

  it("says 'Saved · needs review' after a confirmed save", async () => {
    const { result } = renderHook(() =>
      useCaptureObservation({ capture: async () => ({ id: "obs-1", reviewState: "needs_review" }), onSaved: vi.fn() }),
    );

    await act(async () => {
      await result.current.save(TARGET, CONTEXT);
    });

    expect(result.current.notice).toBe("Saved · needs review");
    expect(result.current.error).toBeNull();
  });

  it("says 'Not saved' with the reason on failure, and adds nothing", async () => {
    const onSaved = vi.fn();
    const refused = new ApiError("invalid_inference", "That analysed frame does not belong to this capture session.", 400);
    const { result } = renderHook(() =>
      useCaptureObservation({
        capture: async () => {
          throw refused;
        },
        onSaved,
      }),
    );

    let saved = true;
    await act(async () => {
      saved = await result.current.save(TARGET, CONTEXT);
    });

    expect(saved).toBe(false);
    expect(onSaved).not.toHaveBeenCalled();
    expect(result.current.error).toBe("Not saved: That analysed frame does not belong to this capture session.");
    expect(result.current.notice).toBeNull();
    expect(result.current.saving).toBe(false);
  });

  it("gives a generic reason when the failure has no message", async () => {
    const { result } = renderHook(() =>
      useCaptureObservation({
        capture: async () => {
          throw "boom";
        },
        onSaved: vi.fn(),
      }),
    );

    await act(async () => {
      await result.current.save(TARGET, CONTEXT);
    });

    expect(result.current.error).toBe("Not saved: something went wrong.");
  });

  it("ignores a second save while one is running", async () => {
    const pending = deferredCapture();
    const { result } = renderHook(() => useCaptureObservation({ capture: pending.capture, onSaved: vi.fn() }));

    act(() => {
      void result.current.save(TARGET, CONTEXT);
      void result.current.save(TARGET, CONTEXT);
    });

    expect(pending.capture).toHaveBeenCalledTimes(1);
  });

  it("clears an old error when the next save starts", async () => {
    const capture = vi
      .fn<() => Promise<CreatedObservation>>()
      .mockRejectedValueOnce(new ApiError("network_error", "Could not reach the Mappa server.", 0))
      .mockResolvedValueOnce({ id: "obs-2", reviewState: "needs_review" });
    const { result } = renderHook(() => useCaptureObservation({ capture, onSaved: vi.fn() }));
    await act(async () => {
      await result.current.save(TARGET, CONTEXT);
    });
    expect(result.current.error).toContain("Not saved");

    await act(async () => {
      await result.current.save(TARGET, CONTEXT);
    });

    expect(result.current.error).toBeNull();
    expect(result.current.notice).toBe("Saved · needs review");
  });
});
