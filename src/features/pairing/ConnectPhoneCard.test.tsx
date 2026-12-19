import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import type { CaptureSessionCreated, CaptureSessionStatus } from "@/lib/schemas";
import { FakeVideoSource } from "@/test/fakeVideoSource";
import { ConnectPhoneCard } from "./ConnectPhoneCard";
import { PhoneConnectionPanel } from "./PhoneConnectionPanel";
import { usePhoneConnection, type PhoneConnectionDeps } from "./usePhoneConnection";

const START = Date.parse("2026-12-18T10:00:00Z");
const TEN_MINUTES_MS = 10 * 60_000;
const POLL_MS = 2_000;

const CREATED: CaptureSessionCreated = {
  sessionId: "s-1",
  pairingUrl: "https://192.168.0.10:5173/capture/token-abc",
  pairingCode: "123456",
  expiresAt: new Date(START + TEN_MINUTES_MS).toISOString(),
};

function sessionStatus(overrides: Partial<CaptureSessionStatus> = {}): CaptureSessionStatus {
  return {
    sessionId: "s-1",
    status: "created",
    transport: null,
    deviceLabel: null,
    createdAt: new Date(START).toISOString(),
    startedAt: null,
    endedAt: null,
    lastTelemetry: null,
    ...overrides,
  };
}

function makeDeps() {
  const source = new FakeVideoSource();
  let current = sessionStatus();
  const deps: PhoneConnectionDeps = {
    createSession: vi.fn(async () => CREATED),
    getSession: vi.fn(async () => current),
    endSession: vi.fn(async () => ({ ...current, status: "ended" as const })),
    createViewerSource: vi.fn(() => source),
    nowMs: () => Date.now(),
  };
  return {
    deps,
    source,
    serverSays: (next: Partial<CaptureSessionStatus>) => {
      current = sessionStatus(next);
    },
  };
}

function Harness({ deps }: { deps: PhoneConnectionDeps }) {
  const phone = usePhoneConnection(deps);
  return (
    <>
      <button onClick={phone.connect}>Connect phone</button>
      <span data-testid="pill">{phone.pill}</span>
      <PhoneConnectionPanel phone={phone} />
    </>
  );
}

async function pass(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function connectAndWait() {
  fireEvent.click(screen.getByRole("button", { name: "Connect phone" }));
  await pass(0);
}

async function pairedAndStreaming(harness: ReturnType<typeof makeDeps>) {
  await connectAndWait();
  harness.serverSays({ status: "paired", transport: "webrtc_local", deviceLabel: "Galaxy test" });
  await pass(POLL_MS);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});
afterEach(() => vi.useRealTimers());

describe("ConnectPhoneCard", () => {
  it("shows the QR code, the six-digit code, the link and the time left", () => {
    render(<ConnectPhoneCard session={CREATED} nowMs={START} onNewCode={() => {}} />);

    expect(screen.getByRole("img", { name: "QR code to join this Mappa session" })).toBeInTheDocument();
    expect(screen.getByText("123456")).toBeInTheDocument();
    expect(screen.getByText(CREATED.pairingUrl)).toBeInTheDocument();
    expect(screen.getByText("Expires in 10:00")).toBeInTheDocument();
    expect(screen.getByText(/join the mappa hotspot, then scan with your phone camera/i)).toBeInTheDocument();
  });

  it("says the code has expired, and offers a new one, once the time is up", () => {
    const onNewCode = vi.fn();
    render(<ConnectPhoneCard session={CREATED} nowMs={START + TEN_MINUTES_MS} onNewCode={onNewCode} />);

    expect(screen.getByText("This code has expired.")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /QR code/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "New code" }));
    expect(onNewCode).toHaveBeenCalled();
  });
});

describe("connecting a phone", () => {
  it("starts with no phone and no session", () => {
    const { deps } = makeDeps();
    render(<Harness deps={deps} />);

    expect(screen.getByText(/no phone connected/i)).toBeInTheDocument();
    expect(deps.createSession).not.toHaveBeenCalled();
  });

  it("creates a session and shows the QR card when Connect phone is pressed", async () => {
    const { deps } = makeDeps();
    render(<Harness deps={deps} />);

    await connectAndWait();

    expect(deps.createSession).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("img", { name: /QR code/ })).toBeInTheDocument();
    expect(screen.getByText("123456")).toBeInTheDocument();
  });

  it("counts the time left down", async () => {
    const { deps } = makeDeps();
    render(<Harness deps={deps} />);
    await connectAndWait();

    await pass(65_000);

    expect(screen.getByText("Expires in 8:55")).toBeInTheDocument();
  });

  it("asks the server about the session every 2 seconds while waiting", async () => {
    const { deps } = makeDeps();
    render(<Harness deps={deps} />);
    await connectAndWait();

    await pass(POLL_MS * 3);

    expect(deps.getSession).toHaveBeenCalledTimes(3);
    expect(deps.getSession).toHaveBeenCalledWith("s-1");
  });

  it("shows why when the session could not be created", async () => {
    const { deps } = makeDeps();
    vi.mocked(deps.createSession).mockRejectedValueOnce(new ApiError("network_error", "Could not reach the Mappa server.", 0));
    render(<Harness deps={deps} />);

    await connectAndWait();

    expect(screen.getByRole("alert")).toHaveTextContent("Could not reach the Mappa server.");
    expect(screen.queryByRole("img", { name: /QR code/ })).toBeNull();
  });

  it("offers a new code when the first one runs out, and stops asking the server", async () => {
    const { deps } = makeDeps();
    render(<Harness deps={deps} />);
    await connectAndWait();

    await pass(TEN_MINUTES_MS + POLL_MS);
    const callsAtExpiry = vi.mocked(deps.getSession).mock.calls.length;
    await pass(POLL_MS * 5);

    expect(screen.getByText("This code has expired.")).toBeInTheDocument();
    expect(vi.mocked(deps.getSession).mock.calls.length).toBe(callsAtExpiry);
    fireEvent.click(screen.getByRole("button", { name: "New code" }));
    await pass(0);
    expect(deps.createSession).toHaveBeenCalledTimes(2);
  });
});

describe("when the phone pairs", () => {
  it("switches from the QR card to the video panel and starts the viewer", async () => {
    const harness = makeDeps();
    render(<Harness deps={harness.deps} />);

    await pairedAndStreaming(harness);

    expect(harness.deps.createViewerSource).toHaveBeenCalledWith("s-1");
    expect(harness.source.start).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("img", { name: /QR code/ })).toBeNull();
    expect(screen.getByText("Phone camera · WebRTC")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Stop session" })).toBeInTheDocument();
  });

  it("puts the viewer's video element into the panel", async () => {
    const harness = makeDeps();
    render(<Harness deps={harness.deps} />);

    await pairedAndStreaming(harness);

    expect(screen.getByTestId("video-slot").contains(harness.source.video)).toBe(true);
  });

  it("starts the viewer only once, however many polls follow", async () => {
    const harness = makeDeps();
    render(<Harness deps={harness.deps} />);

    await pairedAndStreaming(harness);
    await pass(POLL_MS * 3);

    expect(harness.source.start).toHaveBeenCalledTimes(1);
  });

  it("shows the negotiated video size once the video reports it", async () => {
    const harness = makeDeps();
    render(<Harness deps={harness.deps} />);
    await pairedAndStreaming(harness);

    harness.source.setResolution(1280, 720);

    expect(screen.getByText("1280 × 720")).toBeInTheDocument();
  });
});

describe("the stream pill is honest", () => {
  async function streaming() {
    const harness = makeDeps();
    render(<Harness deps={harness.deps} />);
    await pairedAndStreaming(harness);
    return harness;
  }

  it("says CONNECTING while the connection is up but no frame has arrived", async () => {
    const harness = await streaming();
    harness.source.setStatus("connecting");
    expect(screen.getByRole("status", { name: "Stream: CONNECTING" })).toBeInTheDocument();

    harness.source.setStatus("connected");

    expect(screen.getByRole("status", { name: "Stream: CONNECTING" })).toBeInTheDocument();
    expect(screen.queryByText("LIVE")).toBeNull();
  });

  it("says LIVE only while frames are arriving", async () => {
    const harness = await streaming();
    harness.source.setStatus("connected");

    harness.source.frame();
    expect(screen.getByRole("status", { name: "Stream: LIVE" })).toBeInTheDocument();

    await pass(2_100);
    expect(screen.getByRole("status", { name: "Stream: RECONNECTING" })).toBeInTheDocument();
    expect(screen.queryByText("LIVE")).toBeNull();
  });

  it("says RECONNECTING when the phone drops, even if the last frame is recent", async () => {
    const harness = await streaming();
    harness.source.setStatus("connected");
    harness.source.frame();

    harness.source.setStatus("reconnecting");

    expect(screen.getByRole("status", { name: "Stream: RECONNECTING" })).toBeInTheDocument();
  });

  it("says STREAM OFFLINE when the connection fails", async () => {
    const harness = await streaming();

    harness.source.setStatus("offline");

    expect(screen.getByRole("status", { name: "Stream: STREAM OFFLINE" })).toBeInTheDocument();
  });

  it("says the phone stopped sharing when it said goodbye", async () => {
    const harness = await streaming();

    harness.source.setStatus("stopped");

    expect(screen.getByText("The phone stopped sharing.")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Stream: STREAM OFFLINE" })).toBeInTheDocument();
  });
});

describe("ending the session", () => {
  it("Stop session ends it on the server, stops the viewer and returns to no phone", async () => {
    const harness = makeDeps();
    render(<Harness deps={harness.deps} />);
    await pairedAndStreaming(harness);

    fireEvent.click(screen.getByRole("button", { name: "Stop session" }));
    await pass(0);

    expect(harness.deps.endSession).toHaveBeenCalledWith("s-1");
    expect(harness.source.stop).toHaveBeenCalled();
    expect(screen.getByText(/no phone connected/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Stop session" })).toBeNull();
  });

  // Changed on purpose (founder decision, 19 Dec 2026): this used to stop the viewer anyway. On the
  // real phone that left the server session open and the phone camera on while the laptop looked
  // ended, so a stop the server never heard now keeps the session and asks for another try.
  it("keeps the viewer and asks to try again when the server cannot be told", async () => {
    const harness = makeDeps();
    vi.mocked(harness.deps.endSession).mockRejectedValueOnce(new ApiError("network_error", "Could not reach the Mappa server.", 0));
    render(<Harness deps={harness.deps} />);
    await pairedAndStreaming(harness);

    fireEvent.click(screen.getByRole("button", { name: "Stop session" }));
    await pass(0);

    expect(harness.source.stop).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Could not end the session: the server did not answer. Try again.");

    fireEvent.click(screen.getByRole("button", { name: "Stop session" }));
    await pass(0);
    expect(harness.source.stop).toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("notices when the server says the session has ended", async () => {
    const harness = makeDeps();
    render(<Harness deps={harness.deps} />);
    await pairedAndStreaming(harness);

    harness.serverSays({ status: "ended", endedAt: new Date(Date.now()).toISOString() });
    await pass(POLL_MS);

    expect(harness.source.stop).toHaveBeenCalled();
    expect(screen.getByText("Session ended.")).toBeInTheDocument();
  });

  it("tells the person when pairing was locked after too many wrong codes", async () => {
    const harness = makeDeps();
    render(<Harness deps={harness.deps} />);
    await connectAndWait();

    harness.serverSays({ status: "failed" });
    await pass(POLL_MS);

    expect(screen.getByText(/too many wrong codes/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New code" })).toBeInTheDocument();
  });

  it("stops the viewer and the polling when the page goes away", async () => {
    const harness = makeDeps();
    const view = render(<Harness deps={harness.deps} />);
    await pairedAndStreaming(harness);
    const callsBefore = vi.mocked(harness.deps.getSession).mock.calls.length;

    view.unmount();
    await pass(POLL_MS * 3);

    expect(harness.source.stop).toHaveBeenCalled();
    expect(vi.mocked(harness.deps.getSession).mock.calls.length).toBe(callsBefore);
  });
});
