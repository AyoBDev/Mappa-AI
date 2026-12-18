/** Fake dependencies for the phone capture page: no camera, GPS, network or WebRTC. */
import { act } from "@testing-library/react";
import { vi } from "vitest";
import type { CaptureDeps, GpsFix } from "@/features/pairing/captureDeps";
import type { PhonePublisher, PublisherStatus } from "@/features/stream/phonePublisher";
import { fakeCameraStream } from "./fakeWebrtc";

export const SESSION_ID = "session-1";
export const PHONE_SECRET = "phone-secret";
export const GOOD_FIX: GpsFix = { latitude: 8.4966, longitude: 4.5421, accuracyM: 8, headingDeg: null };

export function makeCaptureDeps(overrides: Partial<CaptureDeps> = {}) {
  const camera = fakeCameraStream();
  let nowMs = 1_000_000;
  let reportStatus: (status: PublisherStatus) => void = () => {};
  let reportFix: (fix: GpsFix) => void = () => {};
  let reportGpsUnavailable: (reason: string) => void = () => {};
  const publisher = { start: vi.fn(), stop: vi.fn(), status: "connecting", failureMessage: null } as unknown as PhonePublisher & {
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  };
  const stopGps = vi.fn();
  const releaseScreen = vi.fn();

  const deps: CaptureDeps = {
    canUseCamera: () => true,
    openCamera: vi.fn(async () => camera.stream),
    pair: vi.fn(async () => ({ sessionId: SESSION_ID, phoneSecret: PHONE_SECRET })),
    createPublisher: vi.fn((options) => {
      reportStatus = options.onStatusChange;
      return publisher;
    }),
    watchPosition: vi.fn((onFix, onUnavailable) => {
      reportFix = onFix;
      reportGpsUnavailable = onUnavailable;
      return stopGps;
    }),
    sendTelemetry: vi.fn(async () => {}),
    keepScreenOn: vi.fn(() => releaseScreen),
    deviceLabel: () => "Test phone",
    nowMs: () => nowMs,
    ...overrides,
  };

  return {
    deps,
    camera,
    publisher,
    stopGps,
    releaseScreen,
    setNow: (value: number) => {
      nowMs = value;
    },
    advanceNow: (ms: number) => {
      nowMs += ms;
    },
    publisherStatus: (status: PublisherStatus) => act(() => reportStatus(status)),
    gpsFix: (fix: GpsFix) => act(() => reportFix(fix)),
    gpsUnavailable: (reason = "No GPS fix") => act(() => reportGpsUnavailable(reason)),
  };
}
