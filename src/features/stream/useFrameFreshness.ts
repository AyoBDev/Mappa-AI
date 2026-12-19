import { useEffect, useRef, useState } from "react";
import { FRESHNESS_CHECK_INTERVAL_MS, FRESH_FRAME_WINDOW_MS } from "./constants";
import { FRAME_RATE_WINDOW_MS, framesPerSecond } from "./frameRate";

export interface FrameStats {
  /** True only while the last decoded frame is under 2 s old. */
  fresh: boolean;
  /** Measured from real frame arrivals; null when too few frames arrived to say. */
  framesPerSecond: number | null;
}

/**
 * What the video element is really doing: whether frames are being decoded right now, and how fast.
 * This is what lets the UI say LIVE honestly, whatever the connection state claims.
 */
export function useFrameStats(element: HTMLVideoElement | null): FrameStats {
  const [lastFrameAtMs, setLastFrameAtMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const arrivals = useRef<number[]>([]);

  useEffect(() => {
    setLastFrameAtMs(null);
    arrivals.current = [];
    if (!element) return;
    let callbackId: number | undefined;
    let stopped = false;
    const watchNextFrame = () => {
      callbackId = element.requestVideoFrameCallback(() => {
        if (stopped) return;
        const arrivedAtMs = Date.now();
        arrivals.current = [...arrivals.current.filter((time) => time > arrivedAtMs - FRAME_RATE_WINDOW_MS), arrivedAtMs];
        setLastFrameAtMs(arrivedAtMs);
        setNowMs(arrivedAtMs);
        watchNextFrame();
      });
    };
    watchNextFrame();
    const clock = setInterval(() => setNowMs(Date.now()), FRESHNESS_CHECK_INTERVAL_MS);
    return () => {
      stopped = true;
      clearInterval(clock);
      if (callbackId !== undefined) element.cancelVideoFrameCallback(callbackId);
    };
  }, [element]);

  const fresh = lastFrameAtMs !== null && nowMs - lastFrameAtMs < FRESH_FRAME_WINDOW_MS;
  return { fresh, framesPerSecond: fresh ? framesPerSecond(arrivals.current, nowMs) : null };
}

/** True only while video frames are actually being decoded (CORE section 2, rule 5). */
export function useFrameFreshness(element: HTMLVideoElement | null): boolean {
  return useFrameStats(element).fresh;
}
