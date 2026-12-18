/**
 * Keep the phone screen on while it is filming. The browser drops the lock whenever the page
 * is hidden, so it is requested again each time the page becomes visible. Returns a release function.
 */
export function requestScreenWakeLock(): () => void {
  let sentinel: WakeLockSentinel | null = null;
  let released = false;

  async function acquire() {
    if (released || !("wakeLock" in navigator) || document.visibilityState !== "visible") return;
    try {
      sentinel = await navigator.wakeLock.request("screen");
    } catch {
      // The screen may still dim. That is a nuisance, not a failure of the capture.
    }
  }

  function onVisibilityChange() {
    if (document.visibilityState === "visible") void acquire();
  }

  document.addEventListener("visibilitychange", onVisibilityChange);
  void acquire();

  return () => {
    released = true;
    document.removeEventListener("visibilitychange", onVisibilityChange);
    void sentinel?.release();
  };
}
