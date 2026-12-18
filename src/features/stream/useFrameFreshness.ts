import { useEffect, useState } from "react";
import { FRESHNESS_CHECK_INTERVAL_MS, FRESH_FRAME_WINDOW_MS } from "./constants";

/**
 * True only while video frames are actually being decoded: the last frame is under 2 s old.
 * This is what lets the UI say LIVE honestly, whatever the connection state claims.
 */
export function useFrameFreshness(element: HTMLVideoElement | null): boolean {
  const [lastFrameAtMs, setLastFrameAtMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setLastFrameAtMs(null);
    if (!element) return;
    let callbackId: number | undefined;
    let stopped = false;
    const watchNextFrame = () => {
      callbackId = element.requestVideoFrameCallback(() => {
        if (stopped) return;
        const arrivedAtMs = Date.now();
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

  return lastFrameAtMs !== null && nowMs - lastFrameAtMs < FRESH_FRAME_WINDOW_MS;
}
