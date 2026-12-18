import type { StatusState } from "@/components/ui";
import type { StreamStatus, VideoSourceKind } from "./videoSource";

/**
 * The pill wording for a video source. LIVE needs both a connected transport and frames that
 * are actually arriving (CORE section 2, rule 5), so a connection with no frames never reads LIVE.
 * A prerecorded clip is never live: it reads CLIP PLAYING.
 */
export function streamPillState(
  status: StreamStatus,
  framesAreFresh: boolean,
  hasBeenLive = false,
  kind: VideoSourceKind = "webrtc",
): StatusState {
  switch (status) {
    case "connected":
      if (framesAreFresh) return kind === "prerecorded" ? "clip_playing" : "live";
      // A stream that was live and went quiet is reconnecting, even while the link still says connected.
      return hasBeenLive ? "reconnecting" : "connecting";
    case "connecting":
      return "connecting";
    case "reconnecting":
      return "reconnecting";
    case "idle":
    case "offline":
    case "stopped":
      return "stream_offline";
  }
}
