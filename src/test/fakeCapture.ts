/** Fake dependencies for the phone capture page: no camera, GPS, network or WebRTC. */
import { act } from "@testing-library/react";
import { vi } from "vitest";
import type { CaptureDeps, GpsFix } from "@/features/pairing/captureDeps";
import { createResumeStore, type StoredSession } from "@/features/pairing/resumeStore";
import type { PhonePublisher, PublisherStatus } from "@/features/stream/phonePublisher";
import { fakeCameraStream } from "./fakeWebrtc";

export const SESSION_ID = "session-1";
export const PHONE_SECRET = "phone-secret";
export const GOOD_FIX: GpsFix = { latitude: 8.4966, longitude: 4.5421, accuracyM: 8, headingDeg: null };

export const LINK_TOKEN = "link-token";

function memoryStorage() {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  };
}

/** `storedSession` is what an earlier visit to the page left in sessionStorage for LINK_TOKEN. */
export function makeCaptureDeps(overrides: Partial<CaptureDeps> = {}, storedSession?: StoredSession) {
  const resumeStore = createResumeStore(memoryStorage());
  if (storedSession) resumeStore.save(LINK_TOKEN, storedSession);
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
    resumeStore,
    ...overrides,
  };

  return {
    deps,
    resumeStore,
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
