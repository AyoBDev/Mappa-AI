/**
 * What the command centre needs from any video feed: WebRTC from the phone, the frame-relay
 * fallback (Block G) or the prerecorded clip (Block G). The frame sampler (Block E) reads
 * `getFrameElement()` and never needs to know which one it is.
 */
export type StreamStatus = "idle" | "connecting" | "connected" | "reconnecting" | "offline" | "stopped";

export type VideoSourceKind = "webrtc" | "relay" | "prerecorded";

export interface VideoSource {
  readonly kind: VideoSourceKind;
  readonly status: StreamStatus;
  getFrameElement(): HTMLVideoElement | HTMLCanvasElement | null;
  start(): Promise<void>;
  stop(): void;
  /** Returns a function that removes the listener. */
  onStatusChange(callback: (status: StreamStatus) => void): () => void;
}

/** Shared status bookkeeping for sources: remember the status, tell listeners only about changes. */
export class StatusEmitter {
  private current: StreamStatus = "idle";
  private listeners = new Set<(status: StreamStatus) => void>();

  get status(): StreamStatus {
    return this.current;
  }

  set(next: StreamStatus): void {
    if (next === this.current) return;
    this.current = next;
    for (const listener of [...this.listeners]) listener(next);
  }

  subscribe(callback: (status: StreamStatus) => void): () => void {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }
}
