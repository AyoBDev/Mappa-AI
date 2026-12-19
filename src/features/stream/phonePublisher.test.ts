import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakePeerConnection, FakeSocket, fakeCameraStream } from "@/test/fakeWebrtc";
import { createPhonePublisher, PUBLISHER_FAILED_MESSAGE, type PublisherStatus } from "./phonePublisher";

const SESSION_ID = "session-1";
const PHONE_SECRET = "phone-secret";
const SIGNAL_URL = "wss://192.168.0.10:5173/api/signal/session-1?role=phone";
const ICE_RESTARTS_ALLOWED = 3;
const SOCKET_RETRY_DELAY_MS = 2_000;

function setup(overrides: { iceServers?: RTCIceServer[] } = {}) {
  const camera = fakeCameraStream();
  const statuses: PublisherStatus[] = [];
  const publisher = createPhonePublisher({
    sessionId: SESSION_ID,
    phoneSecret: PHONE_SECRET,
    stream: camera.stream,
    signalUrl: SIGNAL_URL,
    iceServers: overrides.iceServers ?? [],
    socketFactory: FakeSocket.factory,
    peerFactory: FakePeerConnection.factory,
    onStatusChange: (status) => statuses.push(status),
  });
  publisher.start();
  const socket = FakeSocket.latest();
  socket.open();
  return { publisher, socket, statuses, camera };
}

/** Let promises started by a socket message settle. */
async function settle() {
  await vi.advanceTimersByTimeAsync(0);
}

async function phoneJoinedByViewer(socket: FakeSocket) {
  socket.receive({ type: "peer-joined" });
  await settle();
  return FakePeerConnection.latest();
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.reset();
  FakePeerConnection.reset();
});
afterEach(() => vi.useRealTimers());

describe("connecting", () => {
  it("opens the signalling socket and sends the phone secret first", () => {
    const { socket } = setup();
    expect(socket.url).toBe(SIGNAL_URL);
    expect(socket.sent[0]).toEqual({ type: "auth", phoneSecret: PHONE_SECRET });
  });

  it("reports connecting at the start", () => {
    const { statuses } = setup();
    expect(statuses).toEqual(["connecting"]);
  });

  it("does not create a peer connection until the viewer joins", () => {
    setup();
    expect(FakePeerConnection.instances).toHaveLength(0);
  });
});

describe("offering", () => {
  it("sends an offer when the viewer joins", async () => {
    const { socket } = setup();

    await phoneJoinedByViewer(socket);

    expect(socket.sentOfType("offer")).toEqual([{ type: "offer", sdp: "offer-1" }]);
  });

  it("sends video only, with the camera track, capped at 2.5 Mbit/s", async () => {
    const { socket, camera } = setup();

    const peer = await phoneJoinedByViewer(socket);

    expect(peer.transceivers).toHaveLength(1);
    expect(peer.transceivers[0].track).toBe(camera.videoTrack);
    expect(peer.transceivers[0].init).toMatchObject({
      direction: "sendonly",
      sendEncodings: [{ maxBitrate: 2_500_000 }],
    });
  });

  it("uses the configured ICE servers, none by default", async () => {
    const { socket } = setup();
    expect((await phoneJoinedByViewer(socket)).config?.iceServers).toEqual([]);

    FakePeerConnection.reset();
    FakeSocket.reset();
    const stun = [{ urls: "stun:stun.example.test:3478" }];
    const second = setup({ iceServers: stun });
    expect((await phoneJoinedByViewer(second.socket)).config?.iceServers).toEqual(stun);
  });

  it("sends each local ICE candidate to the viewer", async () => {
    const { socket } = setup();
    const peer = await phoneJoinedByViewer(socket);
    const candidate = { candidate: "candidate:1 1 udp 1 192.168.0.20 5000 typ host" };

    peer.emitLocalCandidate(candidate);

    expect(socket.sentOfType("candidate")).toEqual([{ type: "candidate", candidate }]);
  });

  it("applies the viewer's answer and candidates to the peer connection", async () => {
    const { socket } = setup();
    const peer = await phoneJoinedByViewer(socket);

    socket.receive({ type: "answer", sdp: "viewer-answer" });
    socket.receive({ type: "candidate", candidate: { candidate: "remote" } });
    await settle();

    expect(peer.remoteDescription).toEqual({ type: "answer", sdp: "viewer-answer" });
    expect(peer.candidates).toEqual([{ candidate: "remote" }]);
  });

  it("starts a fresh peer connection when a new viewer joins", async () => {
    const { socket } = setup();
    const first = await phoneJoinedByViewer(socket);

    const second = await phoneJoinedByViewer(socket);

    expect(second).not.toBe(first);
    expect(first.closed).toBe(true);
    expect(socket.sentOfType("offer")).toHaveLength(2);
  });
});

describe("connection state", () => {
  it("reports live once the peer connection is connected", async () => {
    const { socket, statuses } = setup();
    const peer = await phoneJoinedByViewer(socket);

    peer.setState("connected");

    expect(statuses.at(-1)).toBe("live");
  });

  it("reports reconnecting while the connection is disconnected", async () => {
    const { socket, statuses } = setup();
    const peer = await phoneJoinedByViewer(socket);
    peer.setState("connected");

    peer.setState("disconnected");

    expect(statuses.at(-1)).toBe("reconnecting");
  });

  it("re-offers with an ICE restart when the connection fails", async () => {
    const { socket } = setup();
    const peer = await phoneJoinedByViewer(socket);

    peer.setState("failed");
    await settle();

    expect(peer.offerOptions.at(-1)).toEqual({ iceRestart: true });
    expect(socket.sentOfType("offer")).toHaveLength(2);
  });

  it("restarts at most 3 times, then reports failure and stops offering", async () => {
    const { socket, statuses, publisher } = setup();
    const peer = await phoneJoinedByViewer(socket);

    for (let attempt = 0; attempt < ICE_RESTARTS_ALLOWED + 1; attempt += 1) {
      peer.setState("failed");
      await settle();
    }

    const restarts = peer.offerOptions.filter((options) => options?.iceRestart === true);
    expect(restarts).toHaveLength(ICE_RESTARTS_ALLOWED);
    expect(statuses.at(-1)).toBe("failed");
    expect(publisher.failureMessage).toBe(PUBLISHER_FAILED_MESSAGE);
    expect(PUBLISHER_FAILED_MESSAGE).toBe("Connection failed, try the fallback");
  });

  it("counts restarts afresh after a successful reconnection", async () => {
    const { socket, statuses } = setup();
    const peer = await phoneJoinedByViewer(socket);
    for (let attempt = 0; attempt < ICE_RESTARTS_ALLOWED; attempt += 1) {
      peer.setState("failed");
      await settle();
    }
    peer.setState("connected");

    peer.setState("failed");
    await settle();

    expect(statuses.at(-1)).toBe("reconnecting");
    expect(peer.offerOptions.filter((options) => options?.iceRestart === true)).toHaveLength(
      ICE_RESTARTS_ALLOWED + 1,
    );
  });
});

describe("the signalling socket", () => {
  it("reports reconnecting and reopens the socket after an unexpected close", async () => {
    const { socket, statuses } = setup();

    socket.serverClose(1006);

    expect(statuses.at(-1)).toBe("reconnecting");
    await vi.advanceTimersByTimeAsync(SOCKET_RETRY_DELAY_MS);
    expect(FakeSocket.instances).toHaveLength(2);
    FakeSocket.latest().open();
    expect(FakeSocket.latest().sent[0]).toEqual({ type: "auth", phoneSecret: PHONE_SECRET });
  });

  it("does not retry when the server rejects the phone secret", async () => {
    const { socket, statuses } = setup();

    socket.serverClose(4401);
    await vi.advanceTimersByTimeAsync(SOCKET_RETRY_DELAY_MS * 3);

    expect(statuses.at(-1)).toBe("failed");
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it("shows reconnecting when the viewer's side goes away", async () => {
    const { socket, statuses } = setup();
    const peer = await phoneJoinedByViewer(socket);
    peer.setState("connected");

    socket.receive({ type: "peer-left" });

    expect(statuses.at(-1)).toBe("reconnecting");
  });
});

describe("recovering after the signalling socket reconnects", () => {
  async function reopenedSocket() {
    await vi.advanceTimersByTimeAsync(SOCKET_RETRY_DELAY_MS);
    const reopened = FakeSocket.latest();
    reopened.open();
    await settle();
    return reopened;
  }

  it("replaces a peer connection that is not connected and offers again with the same camera track", async () => {
    const { socket, camera } = setup();
    const oldPeer = await phoneJoinedByViewer(socket);
    oldPeer.setState("disconnected");

    socket.serverClose(1006);
    const reopened = await reopenedSocket();

    const newPeer = FakePeerConnection.latest();
    expect(newPeer).not.toBe(oldPeer);
    expect(oldPeer.closed).toBe(true);
    expect(reopened.sentOfType("offer")).toHaveLength(1);
    expect(newPeer.transceivers[0].track).toBe(camera.videoTrack);
    expect(camera.videoTrack.stop).not.toHaveBeenCalled();
  });

  it("sends its secret before the new offer", async () => {
    const { socket } = setup();
    await phoneJoinedByViewer(socket);

    socket.serverClose(1006);
    const reopened = await reopenedSocket();

    expect(reopened.sent[0]).toEqual({ type: "auth", phoneSecret: PHONE_SECRET });
    expect(reopened.sent[1]).toMatchObject({ type: "offer" });
  });

  it("keeps a peer connection that is still connected", async () => {
    const { socket } = setup();
    const peer = await phoneJoinedByViewer(socket);
    peer.setState("connected");

    socket.serverClose(1006);
    const reopened = await reopenedSocket();

    expect(FakePeerConnection.instances).toHaveLength(1);
    expect(peer.closed).toBe(false);
    expect(reopened.sentOfType("offer")).toHaveLength(0);
  });

  it("stays live when the socket drops while the video is connected", async () => {
    const { socket, statuses } = setup();
    const peer = await phoneJoinedByViewer(socket);
    peer.setState("connected");

    socket.serverClose(1006);
    await reopenedSocket();

    expect(statuses.at(-1)).toBe("live");
    expect(statuses).not.toContain("reconnecting");
  });

  it("offers again to a viewer that returns after leaving, even if the old connection still reads connected", async () => {
    const { socket } = setup();
    const peer = await phoneJoinedByViewer(socket);
    peer.setState("connected");

    socket.receive({ type: "peer-left" }); // the laptop page reloaded
    socket.receive({ type: "peer-joined" }); // and came back before the old connection timed out
    await settle();

    expect(FakePeerConnection.instances).toHaveLength(2);
    expect(peer.closed).toBe(true);
    expect(socket.sentOfType("offer")).toHaveLength(2);
  });

  it("does not offer on the first connection, before any viewer has joined", async () => {
    const { socket } = setup();

    await settle();

    expect(socket.sentOfType("offer")).toHaveLength(0);
    expect(FakePeerConnection.instances).toHaveLength(0);
  });

  it("does not start a new offer when the viewer joins while the connection is already connected", async () => {
    const { socket } = setup();
    const peer = await phoneJoinedByViewer(socket);
    peer.setState("connected");

    socket.receive({ type: "peer-joined" });
    await settle();

    expect(FakePeerConnection.instances).toHaveLength(1);
    expect(peer.closed).toBe(false);
    expect(socket.sentOfType("offer")).toHaveLength(1);
  });
});

describe("stopping", () => {
  it("tells the viewer, closes everything and does not reconnect", async () => {
    const { socket, statuses, publisher } = setup();
    const peer = await phoneJoinedByViewer(socket);

    publisher.stop();
    socket.serverClose(1000);
    await vi.advanceTimersByTimeAsync(SOCKET_RETRY_DELAY_MS * 2);

    expect(socket.sentOfType("bye")).toHaveLength(1);
    expect(socket.closedWith).not.toBeNull();
    expect(peer.closed).toBe(true);
    expect(statuses.at(-1)).toBe("stopped");
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it("stops when the laptop ends the session", async () => {
    const { socket, statuses } = setup();
    const peer = await phoneJoinedByViewer(socket);

    socket.receive({ type: "bye" });
    socket.serverClose(1000);
    await vi.advanceTimersByTimeAsync(SOCKET_RETRY_DELAY_MS * 2);

    expect(statuses.at(-1)).toBe("stopped");
    expect(peer.closed).toBe(true);
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it("does not stop the camera: the page owns the stream", async () => {
    const { socket, publisher, camera } = setup();
    await phoneJoinedByViewer(socket);

    publisher.stop();

    expect(camera.videoTrack.stop).not.toHaveBeenCalled();
  });
});
