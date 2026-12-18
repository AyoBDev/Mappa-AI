/** Fake WebSocket and RTCPeerConnection for tests: no network, the test drives every event. */
import { vi } from "vitest";

type Listener = (event: unknown) => void;

export class FakeSocket {
  static instances: FakeSocket[] = [];
  static reset() {
    FakeSocket.instances = [];
  }
  static factory = (url: string) => new FakeSocket(url) as unknown as WebSocket;
  static latest(): FakeSocket {
    return FakeSocket.instances[FakeSocket.instances.length - 1];
  }

  readonly sent: Record<string, unknown>[] = [];
  closedWith: number | null = null;
  private listeners: Record<string, Listener[]> = {};

  constructor(readonly url: string) {
    FakeSocket.instances.push(this);
  }

  addEventListener(type: string, listener: Listener) {
    (this.listeners[type] ??= []).push(listener);
  }

  send(data: string) {
    this.sent.push(JSON.parse(data));
  }

  close(code = 1000) {
    this.closedWith = code;
  }

  // Test controls
  open() {
    this.emit("open", {});
  }
  receive(message: Record<string, unknown>) {
    this.emit("message", { data: JSON.stringify(message) });
  }
  serverClose(code: number) {
    this.emit("close", { code });
  }
  sentOfType(type: string) {
    return this.sent.filter((message) => message.type === type);
  }

  private emit(type: string, event: unknown) {
    for (const listener of this.listeners[type] ?? []) listener(event);
  }
}

export class FakePeerConnection {
  static instances: FakePeerConnection[] = [];
  static reset() {
    FakePeerConnection.instances = [];
  }
  static factory = (config?: RTCConfiguration) => new FakePeerConnection(config) as unknown as RTCPeerConnection;
  static latest(): FakePeerConnection {
    return FakePeerConnection.instances[FakePeerConnection.instances.length - 1];
  }

  connectionState: RTCPeerConnectionState = "new";
  closed = false;
  readonly transceivers: { track: unknown; init: RTCRtpTransceiverInit | undefined }[] = [];
  readonly offerOptions: (RTCOfferOptions | undefined)[] = [];
  readonly candidates: unknown[] = [];
  localDescription: RTCSessionDescriptionInit | null = null;
  remoteDescription: RTCSessionDescriptionInit | null = null;
  private listeners: Record<string, Listener[]> = {};
  private offerCount = 0;

  constructor(readonly config?: RTCConfiguration) {
    FakePeerConnection.instances.push(this);
  }

  addEventListener(type: string, listener: Listener) {
    (this.listeners[type] ??= []).push(listener);
  }

  addTransceiver = vi.fn((track: unknown, init?: RTCRtpTransceiverInit) => {
    this.transceivers.push({ track, init });
  });

  async createOffer(options?: RTCOfferOptions) {
    this.offerOptions.push(options);
    this.offerCount += 1;
    return { type: "offer" as const, sdp: `offer-${this.offerCount}` };
  }

  async createAnswer() {
    return { type: "answer" as const, sdp: "answer-sdp" };
  }

  async setLocalDescription(description: RTCSessionDescriptionInit) {
    this.localDescription = description;
  }

  async setRemoteDescription(description: RTCSessionDescriptionInit) {
    this.remoteDescription = description;
  }

  async addIceCandidate(candidate: unknown) {
    this.candidates.push(candidate);
  }

  close() {
    this.closed = true;
    this.connectionState = "closed";
  }

  // Test controls
  setState(state: RTCPeerConnectionState) {
    this.connectionState = state;
    this.emit("connectionstatechange", {});
  }
  emitLocalCandidate(candidate: unknown) {
    this.emit("icecandidate", { candidate });
  }
  emitTrack(stream: unknown) {
    this.emit("track", { streams: [stream] });
  }

  private emit(type: string, event: unknown) {
    for (const listener of this.listeners[type] ?? []) listener(event);
  }
}

export function fakeCameraStream() {
  const videoTrack = {
    kind: "video",
    enabled: true,
    stop: vi.fn(),
    getSettings: () => ({ width: 1280, height: 720 }),
  };
  const stream = { getTracks: () => [videoTrack], getVideoTracks: () => [videoTrack] };
  return { stream: stream as unknown as MediaStream, videoTrack };
}
