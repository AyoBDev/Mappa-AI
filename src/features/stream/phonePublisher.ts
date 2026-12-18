import { MAX_ICE_RESTARTS, MAX_VIDEO_BITRATE_BPS, SIGNAL_RECONNECT_DELAY_MS } from "./constants";
import {
  CLOSE_FORBIDDEN,
  CLOSE_NOT_FOUND,
  CLOSE_REPLACED,
  CLOSE_UNAUTHORISED,
  parseSignalMessage,
  sendSignal,
  type PeerFactory,
  type SignalMessage,
  type SocketFactory,
} from "./signalling";

export type PublisherStatus = "connecting" | "live" | "reconnecting" | "failed" | "stopped";

export const PUBLISHER_FAILED_MESSAGE = "Connection failed, try the fallback";

/** Closing with one of these means retrying would not help. */
const FINAL_CLOSE_STATUS: Record<number, PublisherStatus> = {
  [CLOSE_UNAUTHORISED]: "failed",
  [CLOSE_FORBIDDEN]: "failed",
  [CLOSE_NOT_FOUND]: "failed",
  [CLOSE_REPLACED]: "stopped",
};

export interface PhonePublisherOptions {
  sessionId: string;
  phoneSecret: string;
  stream: MediaStream;
  signalUrl: string;
  iceServers: RTCIceServer[];
  socketFactory: SocketFactory;
  peerFactory: PeerFactory;
  onStatusChange: (status: PublisherStatus) => void;
}

export interface PhonePublisher {
  start(): void;
  stop(): void;
  readonly status: PublisherStatus;
  /** Set once the publisher has given up. */
  readonly failureMessage: string | null;
}

/**
 * The phone is the offerer: it waits for the laptop to join, then sends the camera video
 * (no audio) over a WebRTC peer connection. The camera stream itself belongs to the page.
 */
export function createPhonePublisher(options: PhonePublisherOptions): PhonePublisher {
  let socket: WebSocket | null = null;
  let peer: RTCPeerConnection | null = null;
  let status: PublisherStatus = "connecting";
  let failureMessage: string | null = null;
  let iceRestarts = 0;
  let stopped = false;
  /** The viewer left since the last offer, so the current connection (even if it reads connected) is stale. */
  let viewerLeft = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  function setStatus(next: PublisherStatus) {
    if (next === status && next !== "connecting") return;
    status = next;
    options.onStatusChange(next);
  }

  function giveUp() {
    failureMessage = PUBLISHER_FAILED_MESSAGE;
    setStatus("failed");
  }

  function send(message: SignalMessage) {
    if (socket) sendSignal(socket, message);
  }

  async function offer(iceRestart: boolean) {
    if (!peer) return;
    const description = await peer.createOffer(iceRestart ? { iceRestart: true } : undefined);
    await peer.setLocalDescription(description);
    send({ type: "offer", sdp: description.sdp ?? "" });
  }

  function onConnectionStateChange(connection: RTCPeerConnection) {
    if (connection !== peer || stopped) return;
    switch (connection.connectionState) {
      case "connected":
        iceRestarts = 0;
        setStatus("live");
        break;
      case "disconnected":
        setStatus("reconnecting");
        break;
      case "failed":
        if (iceRestarts >= MAX_ICE_RESTARTS) {
          giveUp();
          return;
        }
        iceRestarts += 1;
        setStatus("reconnecting");
        void offer(true);
        break;
    }
  }

  function newPeerConnection() {
    peer?.close();
    const connection = options.peerFactory({ iceServers: options.iceServers });
    peer = connection;
    for (const track of options.stream.getTracks()) {
      connection.addTransceiver(track, {
        direction: "sendonly",
        streams: [options.stream],
        sendEncodings: track.kind === "video" ? [{ maxBitrate: MAX_VIDEO_BITRATE_BPS }] : undefined,
      });
    }
    connection.addEventListener("icecandidate", (event) => {
      if (event.candidate) send({ type: "candidate", candidate: event.candidate.toJSON?.() ?? event.candidate });
    });
    connection.addEventListener("connectionstatechange", () => onConnectionStateChange(connection));
  }

  function hasLiveConnection(): boolean {
    return peer?.connectionState === "connected" && !viewerLeft;
  }

  /** Replace the peer connection (same camera track) and offer on it. Never stops the camera. */
  async function startFreshOffer() {
    iceRestarts = 0;
    viewerLeft = false;
    newPeerConnection();
    await offer(false);
  }

  async function handle(message: SignalMessage) {
    switch (message.type) {
      case "peer-joined":
        // A working connection is left alone, so repeated prompts cannot make the video flap.
        if (hasLiveConnection()) break;
        await startFreshOffer();
        break;
      case "answer":
        await peer?.setRemoteDescription({ type: "answer", sdp: message.sdp });
        break;
      case "candidate":
        if (message.candidate) await peer?.addIceCandidate(message.candidate);
        break;
      case "peer-left":
        viewerLeft = true;
        setStatus("reconnecting");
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
      sendSignal(current, { type: "auth", phoneSecret: options.phoneSecret });
      // The socket came back (the server may have restarted) and the old connection is not working:
      // offer again rather than wait for a prompt that may never come.
      if (peer && !hasLiveConnection()) void startFreshOffer();
    });
    current.addEventListener("message", (event) => {
      const message = parseSignalMessage((event as MessageEvent).data);
      if (message && !stopped) void handle(message);
    });
    current.addEventListener("close", (event) => {
      if (stopped || current !== socket) return;
      const final = FINAL_CLOSE_STATUS[(event as CloseEvent).code];
      if (final === "failed") giveUp();
      else if (final) setStatus(final);
      else {
        // The video does not travel over this socket, so a connected video stays live.
        if (!hasLiveConnection()) setStatus("reconnecting");
        retryTimer = setTimeout(openSocket, SIGNAL_RECONNECT_DELAY_MS);
      }
    });
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(retryTimer);
    if (socket) {
      try {
        sendSignal(socket, { type: "bye" });
      } catch {
        // the socket may already be closed; stopping must still finish
      }
      socket.close();
    }
    peer?.close();
    setStatus("stopped");
  }

  return {
    start() {
      options.onStatusChange(status);
      openSocket();
    },
    stop,
    get status() {
      return status;
    },
    get failureMessage() {
      return failureMessage;
    },
  };
}
