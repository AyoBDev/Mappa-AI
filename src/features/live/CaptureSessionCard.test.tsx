import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { CaptureSessionStatus, TelemetryPoint } from "@/lib/schemas";
import { CaptureSessionCard } from "./CaptureSessionCard";

const POINT: TelemetryPoint = {
  capturedAt: null,
  receivedAt: "2026-12-18T10:00:00.000Z",
  latitude: 8.496612,
  longitude: 4.542134,
  accuracyM: 7.6,
  headingDeg: 142.2,
};

function status(overrides: Partial<CaptureSessionStatus> = {}): CaptureSessionStatus {
  return {
    sessionId: "s-1",
    status: "paired",
    transport: "webrtc_local",
    deviceLabel: "Galaxy test",
    createdAt: "2026-12-18T10:00:00.000Z",
    startedAt: "2026-12-18T10:00:30.000Z",
    endedAt: null,
    lastTelemetry: null,
    ...overrides,
  };
}

type Props = React.ComponentProps<typeof CaptureSessionCard>;

function setup(props: Partial<Props> = {}) {
  const onEnd = vi.fn();
  render(
    <CaptureSessionCard
      phase="connected"
      status={status()}
      pairingCode="123456"
      expiresAt={null}
      onEnd={onEnd}
      {...props}
    />,
  );
  return { onEnd };
}

describe("CaptureSessionCard with a phone", () => {
  it("shows the real pairing code and no expiry once the phone has paired", () => {
    setup();
    expect(screen.getByText("Code 123456")).toBeInTheDocument();
    expect(screen.queryByText(/Expires/)).toBeNull();
  });

  it("says No GPS fix, and no accuracy, before the phone has sent a position", () => {
    setup();
    expect(screen.getByText("No GPS fix")).toBeInTheDocument();
    expect(screen.getByText("Accuracy / heading")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("shows the phone's position to five decimals, with accuracy and heading", () => {
    setup({ status: status({ lastTelemetry: POINT }) });
    expect(screen.getByText("8.49661, 4.54213")).toBeInTheDocument();
    expect(screen.getByText("±8 m · 142°")).toBeInTheDocument();
  });

  it("shows accuracy alone when the phone gave no heading", () => {
    setup({ status: status({ lastTelemetry: { ...POINT, headingDeg: null } }) });
    expect(screen.getByText("±8 m")).toBeInTheDocument();
  });

  it("names the device the phone reported, and the transport", () => {
    setup();
    expect(screen.getByText("Galaxy test")).toBeInTheDocument();
    expect(screen.getByText("WebRTC (local)")).toBeInTheDocument();
  });

  it("falls back to Phone when the phone gave no device name", () => {
    setup({ status: status({ deviceLabel: null }) });
    expect(screen.getByText("Phone")).toBeInTheDocument();
  });

  it("never shows a battery reading: the app does not collect one", () => {
    const { container } = render(<CaptureSessionCard phase="connected" status={status({ lastTelemetry: POINT })} pairingCode="123456" expiresAt={null} onEnd={() => {}} />);
    expect(container).not.toHaveTextContent(/battery/i);
    expect(container).not.toHaveTextContent(/%/);
  });

  it("ends the session when End session is pressed", () => {
    const { onEnd } = setup();
    fireEvent.click(screen.getByRole("button", { name: "End session" }));
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});

describe("CaptureSessionCard before a phone is paired", () => {
  it("shows the code and when it expires while waiting for the phone", () => {
    setup({ phase: "waiting", status: null, expiresAt: "2026-12-18T16:48:00.000Z" });
    expect(screen.getByText(/^Code 123456 · Expires \d{2}:\d{2}$/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "End session" })).toBeInTheDocument();
  });

  it("tells the operator how to connect when there is no phone, with nothing to end", () => {
    setup({ phase: "idle", status: null, pairingCode: null });
    expect(screen.getByText(/Press Connect phone/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "End session" })).toBeNull();
    expect(screen.queryByText("No GPS fix")).toBeNull();
  });

  it("shows the session without a code when the page was reloaded", () => {
    setup({ pairingCode: null });
    expect(screen.queryByText(/^Code/)).toBeNull();
    expect(screen.getByText("Session paired")).toBeInTheDocument();
  });
});
