import { config } from "@/config";
import { iceServersFromUrls, signalUrl } from "@/features/stream/signalling";
import { createWebrtcViewerSource } from "@/features/stream/webrtcViewerSource";
import { createCaptureSession, endCaptureSession, getCaptureSession } from "./sessionApi";
import type { PhoneConnectionDeps, SessionMemory } from "./usePhoneConnection";

const SESSION_MEMORY_KEY = "mappa.laptop.session";

/** The laptop tab's memory of its paired session. Storage can be blocked; then a reload just starts over. */
export function createBrowserSessionMemory(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">): SessionMemory {
  const attempt = <T,>(action: () => T, fallback: T): T => {
    try {
      return action();
    } catch {
      return fallback;
    }
  };
  return {
    load: () => attempt(() => storage.getItem(SESSION_MEMORY_KEY), null),
    save: (sessionId) => attempt(() => storage.setItem(SESSION_MEMORY_KEY, sessionId), undefined),
    clear: () => attempt(() => storage.removeItem(SESSION_MEMORY_KEY), undefined),
  };
}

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
    sessionMemory: createBrowserSessionMemory(window.sessionStorage),
  };
}
