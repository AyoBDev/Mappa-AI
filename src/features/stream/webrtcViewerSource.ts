import { SIGNAL_RECONNECT_DELAY_MS } from "./constants";
import {
  CLOSE_FORBIDDEN,
  CLOSE_NOT_FOUND,
  parseSignalMessage,
  sendSignal,
  type PeerFactory,
  type SignalMessage,
  type SocketFactory,
} from "./signalling";
import { StatusEmitter, type StreamStatus, type VideoSource } from "./videoSource";

export interface WebrtcViewerOptions {
  signalUrl: string;
  iceServers: RTCIceServer[];
  socketFactory: SocketFactory;
  peerFactory: PeerFactory;
}

const FINAL_CLOSE_CODES = new Set([CLOSE_FORBIDDEN, CLOSE_NOT_FOUND]);
const FINGERPRINT_LINE = /^a=fingerprint:(.+)$/m;

/** The DTLS fingerprint identifies the phone's connection: an ICE restart keeps it, a new one changes it. */
function fingerprintOf(sdp: string): string | null {
  return FINGERPRINT_LINE.exec(sdp)?.[1].trim() ?? null;
}

function createVideoElement(): HTMLVideoElement {
  const video = document.createElement("video");
  video.muted = true;
  video.autoplay = true;
  video.playsInline = true;
  return video;
}

/** Laptop side of the phone link: answers the phone's offer and shows the remote video. */
export function createWebrtcViewerSource(options: WebrtcViewerOptions): VideoSource {
  const emitter = new StatusEmitter();
  const video = createVideoElement();
  let socket: WebSocket | null = null;
  let peer: RTCPeerConnection | null = null;
  let remoteFingerprint: string | null = null;
  let stopped = false;
  let socketsOpened = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  function send(message: SignalMessage) {
    if (socket) sendSignal(socket, message);
  }

  function onConnectionStateChange(connection: RTCPeerConnection) {
    if (connection !== peer || stopped) return;
    const next: Partial<Record<RTCPeerConnectionState, StreamStatus>> = {
      connected: "connected",
      disconnected: "reconnecting",
      failed: "offline",
    };
    const status = next[connection.connectionState];
    if (status) emitter.set(status);
  }

  function newPeerConnection(): RTCPeerConnection {
    peer?.close();
    const connection = options.peerFactory({ iceServers: options.iceServers });
    peer = connection;
    connection.addEventListener("track", (event) => {
      video.srcObject = event.streams[0] ?? null;
    });
    connection.addEventListener("icecandidate", (event) => {
      if (event.candidate) send({ type: "candidate", candidate: event.candidate.toJSON?.() ?? event.candidate });
    });
    connection.addEventListener("connectionstatechange", () => onConnectionStateChange(connection));
    return connection;
  }

  async function answer(sdp: string) {
    const fingerprint = fingerprintOf(sdp);
    const isRestart = peer !== null && fingerprint !== null && fingerprint === remoteFingerprint;
    const connection = isRestart && peer ? peer : newPeerConnection();
    remoteFingerprint = fingerprint;
    await connection.setRemoteDescription({ type: "offer", sdp });
    const description = await connection.createAnswer();
    await connection.setLocalDescription(description);
    send({ type: "answer", sdp: description.sdp ?? "" });
  }

  async function handle(message: SignalMessage) {
    switch (message.type) {
      case "offer":
        await answer(message.sdp);
        break;
      case "candidate":
        if (message.candidate) await peer?.addIceCandidate(message.candidate);
        break;
      case "peer-left":
        emitter.set("reconnecting");
        break;
      case "bye":
        stop();
        break;
    }
  }

  function openSocket() {
    const current = options.socketFactory(options.signalUrl);
    socket = current;
    current.addEventListener("open", () => {
      socketsOpened += 1;
      // A reopened socket with no working video: ask the phone to offer again (the server relays this).
      const isReconnect = socketsOpened > 1;
      if (isReconnect && peer?.connectionState !== "connected") sendSignal(current, { type: "viewer-ready" });
    });
    current.addEventListener("message", (event) => {
      const message = parseSignalMessage((event as MessageEvent).data);
      if (message && !stopped) void handle(message);
    });
    current.addEventListener("close", (event) => {
      if (stopped || current !== socket) return;
      if (FINAL_CLOSE_CODES.has((event as CloseEvent).code)) {
        emitter.set("offline");
        return;
      }
      // The video does not travel over this socket, so a connected video keeps its status.
      if (peer?.connectionState !== "connected") emitter.set("reconnecting");
      retryTimer = setTimeout(openSocket, SIGNAL_RECONNECT_DELAY_MS);
    });
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(retryTimer);
    socket?.close();
    peer?.close();
    video.srcObject = null;
    emitter.set("stopped");
  }

  return {
    kind: "webrtc",
    get status() {
      return emitter.status;
    },
    getFrameElement: () => video,
    async start() {
      emitter.set("connecting");
      openSocket();
    },
    stop,
    onStatusChange: (callback) => emitter.subscribe(callback),
  };
}
