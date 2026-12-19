/**
 * Everything the phone capture page needs from the browser and the network, behind one interface.
 * Tests pass fakes (src/test/fakeCapture.ts); the app uses `createBrowserCaptureDeps()`.
 */
import { config } from "@/config";
import type { PairResult } from "@/lib/schemas";
import { CAMERA_CONSTRAINTS } from "@/features/stream/constants";
import { createPhonePublisher, type PhonePublisher, type PublisherStatus } from "@/features/stream/phonePublisher";
import { describeDevice } from "@/features/stream/phone/describeDevice";
import { requestScreenWakeLock } from "@/features/stream/phone/wakeLock";
import { iceServersFromUrls, signalUrl } from "@/features/stream/signalling";
import { createResumeStore, type ResumeStore } from "./resumeStore";
import { pairPhone, sendTelemetry, type PairCredential, type TelemetryPayload } from "./sessionApi";

export interface GpsFix {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  headingDeg: number | null;
}

export interface PublisherRequest {
  sessionId: string;
  phoneSecret: string;
  stream: MediaStream;
  onStatusChange: (status: PublisherStatus) => void;
}

export interface CaptureDeps {
  /** False on a page that is not a secure context, where the browser hides the camera. */
  canUseCamera(): boolean;
  openCamera(): Promise<MediaStream>;
  pair(credential: PairCredential, deviceLabel: string): Promise<PairResult>;
  createPublisher(request: PublisherRequest): PhonePublisher;
  /** Returns a function that stops watching. `onUnavailable` is given a reason to show. */
  watchPosition(onFix: (fix: GpsFix) => void, onUnavailable: (reason: string) => void): () => void;
  sendTelemetry(sessionId: string, phoneSecret: string, point: TelemetryPayload): Promise<void>;
  /** Keeps the screen on; returns a function that lets it sleep again. */
  keepScreenOn(): () => void;
  /** Remembers the paired session so a reload of the page can rejoin it. */
  resumeStore: ResumeStore;
  deviceLabel(): string;
  nowMs(): number;
}

const GEOLOCATION_PERMISSION_DENIED = 1;
const GEOLOCATION_TIMEOUT = 3;

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function watchBrowserPosition(onFix: (fix: GpsFix) => void, onUnavailable: (reason: string) => void): () => void {
  if (!navigator.geolocation) {
    onUnavailable("This browser cannot share a location.");
    return () => {};
  }
  const watchId = navigator.geolocation.watchPosition(
    ({ coords }) =>
      onFix({
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracyM: finiteOrNull(coords.accuracy),
        headingDeg: finiteOrNull(coords.heading),
      }),
    (error) => {
      // A timeout only means "no fix yet": the watch keeps trying, so stay on "acquiring".
      if (error.code === GEOLOCATION_TIMEOUT) return;
      onUnavailable(
        error.code === GEOLOCATION_PERMISSION_DENIED
          ? "Location permission was denied."
          : "No GPS fix. Indoors this can take a while or fail.",
      );
    },
    { enableHighAccuracy: true },
  );
  return () => navigator.geolocation.clearWatch(watchId);
}

export function createBrowserCaptureDeps(): CaptureDeps {
  return {
    canUseCamera: () => window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia),
    openCamera: () => navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS),
    pair: (credential, deviceLabel) => pairPhone(credential, deviceLabel),
    createPublisher: (request) =>
      createPhonePublisher({
        ...request,
        signalUrl: signalUrl(request.sessionId, "phone"),
        iceServers: iceServersFromUrls(config.stunUrls),
        socketFactory: (url) => new WebSocket(url),
        peerFactory: (peerConfig) => new RTCPeerConnection(peerConfig),
      }),
    watchPosition: watchBrowserPosition,
    sendTelemetry: (sessionId, phoneSecret, point) => sendTelemetry(sessionId, phoneSecret, point),
    keepScreenOn: requestScreenWakeLock,
    resumeStore: createResumeStore(window.sessionStorage),
    deviceLabel: () => describeDevice(navigator.userAgent),
    nowMs: () => Date.now(),
  };
}
