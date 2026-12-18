/** Timing and size limits for the phone page and the video link, in one place. */

/** LIVE is shown only if a video frame was decoded this recently (CORE section 2, rule 5). */
export const FRESH_FRAME_WINDOW_MS = 2_000;
export const FRESHNESS_CHECK_INTERVAL_MS = 500;

/** The phone sends a position at least this often, or sooner when it moves. */
export const TELEMETRY_MIN_INTERVAL_MS = 5_000;
export const TELEMETRY_MIN_MOVE_METRES = 10;
/** A fix less precise than this is shown as "Low accuracy". */
export const LOW_ACCURACY_THRESHOLD_METRES = 50;

/** The phone gives up re-offering after this many ICE restarts in a row. */
export const MAX_ICE_RESTARTS = 3;
export const MAX_VIDEO_BITRATE_BPS = 2_500_000;
/** How long the phone waits before reopening a signalling socket that closed unexpectedly. */
export const SIGNAL_RECONNECT_DELAY_MS = 2_000;

export const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  video: {
    facingMode: { ideal: "environment" },
    width: { ideal: 1280 },
    height: { ideal: 720 },
    frameRate: { ideal: 20, max: 24 },
  },
};

/** How often the laptop asks the server about the session. */
export const SESSION_POLL_INTERVAL_MS = 2_000;
