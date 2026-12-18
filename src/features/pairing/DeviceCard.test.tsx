import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CaptureSessionStatus, TelemetryPoint } from "@/lib/schemas";
import { DeviceCard } from "./DeviceCard";

const STARTED_AT = "2026-12-18T10:00:00.000Z";
const NOW_MS = Date.parse(STARTED_AT) + 125_000;

const POINT: TelemetryPoint = {
  capturedAt: null,
  receivedAt: new Date(NOW_MS - 3_000).toISOString(),
  latitude: 8.4966,
  longitude: 4.5421,
  accuracyM: 12.4,
  headingDeg: null,
};

function status(overrides: Partial<CaptureSessionStatus> = {}): CaptureSessionStatus {
  return {
    sessionId: "s-1",
    status: "paired",
    transport: "webrtc_local",
    deviceLabel: "Galaxy test",
    createdAt: STARTED_AT,
    startedAt: STARTED_AT,
    endedAt: null,
    lastTelemetry: null,
    ...overrides,
  };
}

describe("DeviceCard", () => {
  it("says no device is paired before a session", () => {
    render(<DeviceCard status={null} streamPill="stream_offline" nowMs={NOW_MS} />);

    expect(screen.getByText("No device paired.")).toBeInTheDocument();
  });

  it("shows the device, transport and how long the session has run", () => {
    render(<DeviceCard status={status()} streamPill="live" nowMs={NOW_MS} />);

    expect(screen.getByText("Galaxy test")).toBeInTheDocument();
    expect(screen.getByText("WebRTC (local)")).toBeInTheDocument();
    expect(screen.getByText("2:05")).toBeInTheDocument();
  });

  it("describes the camera from what the stream is really doing", () => {
    const { rerender } = render(<DeviceCard status={status()} streamPill="live" nowMs={NOW_MS} />);
    expect(screen.getByText("Streaming")).toBeInTheDocument();

    rerender(<DeviceCard status={status()} streamPill="reconnecting" nowMs={NOW_MS} />);
    expect(screen.getByText("Reconnecting")).toBeInTheDocument();

    rerender(<DeviceCard status={status()} streamPill="stream_offline" nowMs={NOW_MS} />);
    expect(screen.getByText("No live video")).toBeInTheDocument();
    expect(screen.queryByText("Streaming")).toBeNull();
  });

  it("waits for the first GPS point without inventing one", () => {
    render(<DeviceCard status={status()} streamPill="live" nowMs={NOW_MS} />);

    expect(screen.getByText("Waiting for first fix")).toBeInTheDocument();
    expect(screen.queryByText(/\d\.\d{5}/)).toBeNull();
  });

  it("shows the last position, its accuracy and when it arrived", () => {
    render(<DeviceCard status={status({ lastTelemetry: POINT })} streamPill="live" nowMs={NOW_MS} />);

    expect(screen.getByText("Located")).toBeInTheDocument();
    expect(screen.getByText("8.49660, 4.54210")).toBeInTheDocument();
    expect(screen.getByText("±12 m")).toBeInTheDocument();
    expect(screen.getByText(/\d{2}:\d{2}:\d{2}/)).toBeInTheDocument();
  });

  it("flags a poor fix as low accuracy", () => {
    const poor = { ...POINT, accuracyM: 80 };
    render(<DeviceCard status={status({ lastTelemetry: poor })} streamPill="live" nowMs={NOW_MS} />);

    expect(screen.getByText("Low accuracy")).toBeInTheDocument();
  });

  it("says the fix is out of date when no point has arrived for a while", () => {
    const old = { ...POINT, receivedAt: new Date(NOW_MS - 60_000).toISOString() };
    render(<DeviceCard status={status({ lastTelemetry: old })} streamPill="live" nowMs={NOW_MS} />);

    expect(screen.getByText("No recent fix")).toBeInTheDocument();
    expect(screen.queryByText("Located")).toBeNull();
  });

  it("stops the session clock when the session has ended", () => {
    const ended = status({ status: "ended", endedAt: new Date(Date.parse(STARTED_AT) + 60_000).toISOString() });
    render(<DeviceCard status={ended} streamPill="stream_offline" nowMs={NOW_MS} />);

    expect(screen.getByText("1:00")).toBeInTheDocument();
  });
});
