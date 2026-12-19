/** Shared types and helpers for the signalling WebSocket (`/api/signal/{id}`). */

export type SignalMessage =
  | { type: "auth"; phoneSecret: string }
  | { type: "ready" }
  | { type: "peer-joined" }
  | { type: "peer-left" }
  /** Viewer to phone, via the server (which passes it on as `peer-joined`): "offer to me again". */
  | { type: "viewer-ready" }
  | { type: "bye" }
  | { type: "offer"; sdp: string }
  | { type: "answer"; sdp: string }
  | { type: "candidate"; candidate: RTCIceCandidateInit | null };

export type SocketFactory = (url: string) => WebSocket;
export type PeerFactory = (config: RTCConfiguration) => RTCPeerConnection;

export type SignalRole = "phone" | "viewer";

/** Close codes the server uses (server/app/signalling.py). */
export const CLOSE_UNAUTHORISED = 4401;
export const CLOSE_FORBIDDEN = 4403;
export const CLOSE_NOT_FOUND = 4404;
export const CLOSE_REPLACED = 4409;

const SECURE_PAGE_PROTOCOL = "https:";

export function signalUrl(
  sessionId: string,
  role: SignalRole,
  location: Pick<Location, "protocol" | "host"> = window.location,
): string {
  const scheme = location.protocol === SECURE_PAGE_PROTOCOL ? "wss" : "ws";
  return `${scheme}://${location.host}/api/signal/${encodeURIComponent(sessionId)}?role=${role}`;
}

export function parseSignalMessage(data: unknown): SignalMessage | null {
  if (typeof data !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(data);
    if (typeof parsed === "object" && parsed !== null && typeof (parsed as { type?: unknown }).type === "string") {
      return parsed as SignalMessage;
    }
  } catch {
    // not JSON: ignore it
  }
  return null;
}

export function sendSignal(socket: WebSocket, message: SignalMessage): void {
  socket.send(JSON.stringify(message));
}

export function iceServersFromUrls(urls: readonly string[]): RTCIceServer[] {
  return urls.length > 0 ? [{ urls: [...urls] }] : [];
}
