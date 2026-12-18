import { config } from "@/config";
import { iceServersFromUrls, signalUrl } from "@/features/stream/signalling";
import { createWebrtcViewerSource } from "@/features/stream/webrtcViewerSource";
import { createCaptureSession, endCaptureSession, getCaptureSession } from "./sessionApi";
import type { PhoneConnectionDeps } from "./usePhoneConnection";

/** The real laptop-side dependencies: the API, WebSockets and RTCPeerConnection. */
export function createBrowserPhoneDeps(): PhoneConnectionDeps {
  return {
    createSession: () => createCaptureSession(),
    getSession: (sessionId) => getCaptureSession(sessionId),
    endSession: (sessionId) => endCaptureSession(sessionId),
    createViewerSource: (sessionId) =>
      createWebrtcViewerSource({
        signalUrl: signalUrl(sessionId, "viewer"),
        iceServers: iceServersFromUrls(config.stunUrls),
        socketFactory: (url) => new WebSocket(url),
        peerFactory: (peerConfig) => new RTCPeerConnection(peerConfig),
      }),
    nowMs: () => Date.now(),
  };
}
