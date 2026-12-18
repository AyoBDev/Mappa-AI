import { act } from "@testing-library/react";
import { vi } from "vitest";
import { StatusEmitter, type StreamStatus, type VideoSource, type VideoSourceKind } from "@/features/stream/videoSource";

/** A VideoSource the test drives by hand: set its status, and deliver video frames. */
export class FakeVideoSource implements VideoSource {
  readonly kind: VideoSourceKind;
  readonly video = document.createElement("video");
  readonly start = vi.fn(async () => {});
  readonly stop = vi.fn();
  private readonly emitter = new StatusEmitter();
  private pendingFrame: (() => void) | undefined;

  constructor(kind: VideoSourceKind = "webrtc") {
    this.kind = kind;
    Object.assign(this.video, {
      requestVideoFrameCallback: (callback: () => void) => {
        this.pendingFrame = callback;
        return 1;
      },
      cancelVideoFrameCallback: () => {
        this.pendingFrame = undefined;
      },
    });
  }

  get status(): StreamStatus {
    return this.emitter.status;
  }

  getFrameElement() {
    return this.video;
  }

  onStatusChange(callback: (status: StreamStatus) => void) {
    return this.emitter.subscribe(callback);
  }

  // Test controls
  setStatus(status: StreamStatus) {
    act(() => this.emitter.set(status));
  }

  /** One decoded video frame arrives. */
  frame() {
    const callback = this.pendingFrame;
    this.pendingFrame = undefined;
    act(() => callback?.());
  }

  setResolution(width: number, height: number) {
    Object.defineProperty(this.video, "videoWidth", { value: width, configurable: true });
    Object.defineProperty(this.video, "videoHeight", { value: height, configurable: true });
    act(() => {
      this.video.dispatchEvent(new Event("resize"));
    });
  }
}
