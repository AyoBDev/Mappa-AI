import type { VideoSourceKind } from "./videoSource";

/** Only frames from this recent window count, so the rate follows what the stream does now. */
export const FRAME_RATE_WINDOW_MS = 1_500;
/** Below this many frames in the window a rate would be a guess, so none is shown. */
const MIN_FRAMES_TO_MEASURE = 2;
const MS_PER_SECOND = 1_000;

/** Measured frames per second from real frame arrival times (ms), or null when it cannot be measured. */
export function framesPerSecond(arrivalsMs: readonly number[], nowMs: number): number | null {
  const recent = arrivalsMs.filter((arrivedAt) => arrivedAt > nowMs - FRAME_RATE_WINDOW_MS);
  if (recent.length < MIN_FRAMES_TO_MEASURE) return null;
  return recent.length / (FRAME_RATE_WINDOW_MS / MS_PER_SECOND);
}

/** The transport chip beside the stream pill. The clip and the relay already carry their own label tag. */
export function transportChipText(kind: VideoSourceKind, fps: number | null): string | null {
  if (kind !== "webrtc") return null;
  return fps === null ? "WebRTC" : `WebRTC · ${Math.round(fps)} fps`;
}
