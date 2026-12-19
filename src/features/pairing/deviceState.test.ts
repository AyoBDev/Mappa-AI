import { describe, expect, it } from "vitest";
import type { TelemetryPoint } from "@/lib/schemas";
import { formatClockDuration, gpsPillState, gpsStateForTelemetry, transportLabel } from "./deviceState";

const RECEIVED_AT = "2026-12-18T10:00:00.000Z";
const RECEIVED_AT_MS = Date.parse(RECEIVED_AT);

function point(overrides: Partial<TelemetryPoint> = {}): TelemetryPoint {
  return {
    capturedAt: null,
    receivedAt: RECEIVED_AT,
    latitude: 8.4966,
    longitude: 4.5421,
    accuracyM: 10,
    headingDeg: null,
    ...overrides,
  };
}

describe("gpsStateForTelemetry", () => {
  it("is waiting before any point has arrived", () => {
    expect(gpsStateForTelemetry(null, RECEIVED_AT_MS)).toBe("waiting");
  });

  it("is located for a recent, accurate point", () => {
    expect(gpsStateForTelemetry(point(), RECEIVED_AT_MS + 4_000)).toBe("located");
  });

  it("is low accuracy beyond 50 metres", () => {
    expect(gpsStateForTelemetry(point({ accuracyM: 51 }), RECEIVED_AT_MS)).toBe("low_accuracy");
  });

  it("treats an unreported accuracy as located, not as precise or imprecise", () => {
    expect(gpsStateForTelemetry(point({ accuracyM: null }), RECEIVED_AT_MS)).toBe("located");
  });

  it("is stale when no point has arrived for more than 15 seconds", () => {
    expect(gpsStateForTelemetry(point(), RECEIVED_AT_MS + 15_001)).toBe("stale");
  });

  it("is still located at exactly 15 seconds", () => {
    expect(gpsStateForTelemetry(point(), RECEIVED_AT_MS + 15_000)).toBe("located");
  });
});

describe("formatClockDuration", () => {
  it.each([
    [0, "0:00"],
    [45_000, "0:45"],
    [125_000, "2:05"],
    [3_723_000, "1:02:03"],
    [-5_000, "0:00"],
  ])("%i ms is %s", (milliseconds, expected) => {
    expect(formatClockDuration(milliseconds)).toBe(expected);
  });
});

describe("transportLabel", () => {
  it("names each transport in plain words", () => {
    expect(transportLabel("webrtc_local")).toBe("WebRTC (local)");
    expect(transportLabel("relay")).toBe("Frame relay (fallback)");
    expect(transportLabel("prerecorded")).toBe("Prerecorded clip");
    expect(transportLabel(null)).toBe("Not connected");
  });
});

describe("gpsPillState", () => {
  it("is offline when no phone is paired", () => {
    expect(gpsPillState(false, null, RECEIVED_AT_MS)).toBe("gps_offline");
  });

  it("is acquiring for a paired phone that has sent nothing yet", () => {
    expect(gpsPillState(true, null, RECEIVED_AT_MS)).toBe("gps_acquiring");
  });

  it("follows the freshness and accuracy of the last point", () => {
    expect(gpsPillState(true, point(), RECEIVED_AT_MS)).toBe("gps_located");
    expect(gpsPillState(true, point({ accuracyM: 90 }), RECEIVED_AT_MS)).toBe("gps_low_accuracy");
    expect(gpsPillState(true, point(), RECEIVED_AT_MS + 60_000)).toBe("gps_unavailable");
  });
});
