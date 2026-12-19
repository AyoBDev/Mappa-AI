import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakePeerConnection, FakeSocket } from "@/test/fakeWebrtc";
import type { StreamStatus } from "./videoSource";
import { createWebrtcViewerSource } from "./webrtcViewerSource";

const VIEWER_URL = "wss://localhost:5173/api/signal/session-1?role=viewer";
const SOCKET_RETRY_DELAY_MS = 2_000;
const offerFrom = (fingerprint: string) => ({ type: "offer", sdp: `v=0\r\na=fingerprint:sha-256 ${fingerprint}\r\n` });

function setup(iceServers: RTCIceServer[] = []) {
  const source = createWebrtcViewerSource({
    signalUrl: VIEWER_URL,
    iceServers,
    socketFactory: FakeSocket.factory,
    peerFactory: FakePeerConnection.factory,
  });
  const statuses: StreamStatus[] = [];
  source.onStatusChange((status) => statuses.push(status));
  return { source, statuses };
}

async function started(iceServers: RTCIceServer[] = []) {
  const context = setup(iceServers);
  await context.source.start();
  const socket = FakeSocket.latest();
  socket.open();
  return { ...context, socket };
}

async function settle() {
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.reset();
  FakePeerConnection.reset();
});
afterEach(() => vi.useRealTimers());

describe("a viewer source", () => {
  it("is a WebRTC source that has not started", () => {
    const { source } = setup();
    expect(source.kind).toBe("webrtc");
    expect(source.status).toBe("idle");
  });

  it("connects to the signalling socket as the viewer and reports connecting", async () => {
    const { socket, statuses } = await started();
    expect(socket.url).toBe(VIEWER_URL);
    expect(statuses).toEqual(["connecting"]);
  });

  it("offers a muted, inline, autoplaying video element for the frame sampler", async () => {
    const { source } = await started();
    const element = source.getFrameElement() as HTMLVideoElement;
    expect(element.tagName).toBe("VIDEO");
    expect(element.muted).toBe(true);
    expect(element.autoplay).toBe(true);
    expect(element.playsInline).toBe(true);
  });
});

describe("answering", () => {
  it("answers the phone's offer and sends the answer back", async () => {
    const { socket } = await started();

    socket.receive(offerFrom("AA:11"));
    await settle();

    const peer = FakePeerConnection.latest();
    expect(peer.remoteDescription).toEqual(offerFrom("AA:11"));
    expect(peer.localDescription).toEqual({ type: "answer", sdp: "answer-sdp" });
    expect(socket.sentOfType("answer")).toEqual([{ type: "answer", sdp: "answer-sdp" }]);
  });

  it("uses the configured ICE servers", async () => {
    const stun = [{ urls: "stun:stun.example.test:3478" }];
    const { socket } = await started(stun);

    socket.receive(offerFrom("AA:11"));
    await settle();

    expect(FakePeerConnection.latest().config?.iceServers).toEqual(stun);
  });

  it("attaches the remote video stream to the video element", async () => {
    const { source, socket } = await started();
    socket.receive(offerFrom("AA:11"));
    await settle();
    const remoteStream = { id: "remote-stream" };

    FakePeerConnection.latest().emitTrack(remoteStream);

    expect((source.getFrameElement() as HTMLVideoElement).srcObject).toBe(remoteStream);
  });

  it("applies the phone's candidates and sends its own", async () => {
    const { socket } = await started();
    socket.receive(offerFrom("AA:11"));
    await settle();
    const peer = FakePeerConnection.latest();

    socket.receive({ type: "candidate", candidate: { candidate: "from-phone" } });
    peer.emitLocalCandidate({ candidate: "from-laptop" });
    await settle();

    expect(peer.candidates).toEqual([{ candidate: "from-phone" }]);
    expect(socket.sentOfType("candidate")).toEqual([{ type: "candidate", candidate: { candidate: "from-laptop" } }]);
  });

  it("keeps the same peer connection for an ICE restart (same DTLS fingerprint)", async () => {
    const { socket } = await started();
    socket.receive(offerFrom("AA:11"));
    await settle();
    const first = FakePeerConnection.latest();

    socket.receive(offerFrom("AA:11"));
    await settle();

    expect(FakePeerConnection.instances).toHaveLength(1);
    expect(first.closed).toBe(false);
    expect(socket.sentOfType("answer")).toHaveLength(2);
  });

  it("starts a fresh peer connection when a new phone connection offers (new fingerprint)", async () => {
    const { socket } = await started();
    socket.receive(offerFrom("AA:11"));
    await settle();
    const first = FakePeerConnection.latest();

    socket.receive(offerFrom("BB:22"));
    await settle();

    expect(FakePeerConnection.instances).toHaveLength(2);
    expect(first.closed).toBe(true);
  });
});

describe("a newer offer", () => {
  it("replaces a connection that is already set up and answers from the new one", async () => {
    const { socket } = await started();
    socket.receive(offerFrom("AA:11"));
    await settle();
    const first = FakePeerConnection.latest();
    first.setState("connected");

    socket.receive(offerFrom("BB:22"));
    await settle();

    const second = FakePeerConnection.latest();
    expect(second).not.toBe(first);
    expect(first.closed).toBe(true);
    expect(second.remoteDescription).toMatchObject({ type: "offer" });
    expect(socket.sentOfType("answer")).toHaveLength(2);
  });

  it("shows the new connection's status, not the closed one's", async () => {
    const { socket, statuses } = await started();
    socket.receive(offerFrom("AA:11"));
    await settle();
    const first = FakePeerConnection.latest();
    socket.receive(offerFrom("BB:22"));
    await settle();

    FakePeerConnection.latest().setState("connected");
    first.setState("failed");

    expect(statuses.at(-1)).toBe("connected");
  });
});

describe("a signalling socket that drops while the video is connected", () => {
  it("does not change the status: the video does not travel over that socket", async () => {
    const { socket, statuses } = await started();
    socket.receive(offerFrom("AA:11"));
    await settle();
    FakePeerConnection.latest().setState("connected");

    socket.serverClose(1006);
    await vi.advanceTimersByTimeAsync(SOCKET_RETRY_DELAY_MS);
    FakeSocket.latest().open();

    expect(statuses.at(-1)).toBe("connected");
    expect(statuses).not.toContain("reconnecting");
  });

  it("still reconnects the socket", async () => {
    const { socket } = await started();
    socket.receive(offerFrom("AA:11"));
    await settle();
    FakePeerConnection.latest().setState("connected");

    socket.serverClose(1006);
    await vi.advanceTimersByTimeAsync(SOCKET_RETRY_DELAY_MS);

    expect(FakeSocket.instances).toHaveLength(2);
  });
});

describe("asking the phone to offer again", () => {
  async function reopenedViewerSocket(previous: FakeSocket) {
    previous.serverClose(1006);
    await vi.advanceTimersByTimeAsync(SOCKET_RETRY_DELAY_MS);
    const reopened = FakeSocket.latest();
    reopened.open();
    return reopened;
  }

  it("sends viewer-ready when its socket reopens while not connected", async () => {
    const { socket } = await started();

    const reopened = await reopenedViewerSocket(socket);

    expect(reopened.sentOfType("viewer-ready")).toEqual([{ type: "viewer-ready" }]);
  });

  it("sends viewer-ready when the socket reopens and the connection has failed", async () => {
    const { socket } = await started();
    socket.receive(offerFrom("AA:11"));
    await settle();
    FakePeerConnection.latest().setState("failed");

    const reopened = await reopenedViewerSocket(socket);

    expect(reopened.sentOfType("viewer-ready")).toHaveLength(1);
  });

  it("stays quiet when its socket reopens and the video is still connected", async () => {
    const { socket } = await started();
    socket.receive(offerFrom("AA:11"));
    await settle();
    FakePeerConnection.latest().setState("connected");

    const reopened = await reopenedViewerSocket(socket);

    expect(reopened.sentOfType("viewer-ready")).toHaveLength(0);
  });

  it("does not send viewer-ready on the first connection", async () => {
    const { socket } = await started();

    expect(socket.sentOfType("viewer-ready")).toHaveLength(0);
  });
});

describe("status", () => {
  async function connected() {
    const context = await started();
    context.socket.receive(offerFrom("AA:11"));
    await settle();
    return { ...context, peer: FakePeerConnection.latest() };
  }

  it("is connected when the peer connection connects", async () => {
    const { peer, statuses } = await connected();
    peer.setState("connected");
    expect(statuses.at(-1)).toBe("connected");
  });

  it("is reconnecting while the peer connection is disconnected", async () => {
    const { peer, statuses, source } = await connected();
    peer.setState("connected");
    peer.setState("disconnected");
    expect(statuses.at(-1)).toBe("reconnecting");
    expect(source.status).toBe("reconnecting");
  });

  it("is offline when the peer connection fails", async () => {
    const { peer, statuses } = await connected();
    peer.setState("failed");
    expect(statuses.at(-1)).toBe("offline");
  });

  it("is reconnecting when the phone's side leaves", async () => {
    const { socket, peer, statuses } = await connected();
    peer.setState("connected");
    socket.receive({ type: "peer-left" });
    expect(statuses.at(-1)).toBe("reconnecting");
  });

  it("is stopped when the session ends", async () => {
    const { socket, statuses } = await connected();
    socket.receive({ type: "bye" });
    expect(statuses.at(-1)).toBe("stopped");
  });

  it("only reports a change once", async () => {
    const { peer, statuses } = await connected();
    peer.setState("connected");
    peer.setState("connected");
    expect(statuses.filter((status) => status === "connected")).toHaveLength(1);
  });

  it("lets a listener unsubscribe", async () => {
    const { source, peer } = await connected();
    const listener = vi.fn();
    const unsubscribe = source.onStatusChange(listener);
    unsubscribe();
    peer.setState("connected");
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("the signalling socket", () => {
  it("reopens after an unexpected close and shows reconnecting", async () => {
    const { socket, statuses } = await started();

    socket.serverClose(1006);

    expect(statuses.at(-1)).toBe("reconnecting");
    await vi.advanceTimersByTimeAsync(SOCKET_RETRY_DELAY_MS);
    expect(FakeSocket.instances).toHaveLength(2);
  });

  it("goes offline without retrying when the server refuses the viewer", async () => {
    const { socket, statuses } = await started();

    socket.serverClose(4403);
    await vi.advanceTimersByTimeAsync(SOCKET_RETRY_DELAY_MS * 3);

    expect(statuses.at(-1)).toBe("offline");
    expect(FakeSocket.instances).toHaveLength(1);
  });
});

describe("stopping", () => {
  it("closes the socket and peer connection, clears the video and does not reconnect", async () => {
    const { source, socket, statuses } = await started();
    socket.receive(offerFrom("AA:11"));
    await settle();
    const peer = FakePeerConnection.latest();
    peer.emitTrack({ id: "remote-stream" });

    source.stop();
    socket.serverClose(1000);
    await vi.advanceTimersByTimeAsync(SOCKET_RETRY_DELAY_MS * 2);

    expect(socket.closedWith).not.toBeNull();
    expect(peer.closed).toBe(true);
    expect((source.getFrameElement() as HTMLVideoElement).srcObject).toBeNull();
    expect(statuses.at(-1)).toBe("stopped");
    expect(FakeSocket.instances).toHaveLength(1);
  });
});
