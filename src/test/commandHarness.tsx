import { act, fireEvent, screen } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { vi } from "vitest";
import type { CaptureTarget } from "@/features/observations/captureObservation";
import type { PhoneConnectionDeps } from "@/features/pairing/usePhoneConnection";
import { commandChildRoutes } from "@/pages/command/commandRoutes";
import Command, { type CommandProps } from "@/pages/Command";
import type { CaptureSessionStatus, HealthResponse, InferenceResult, TelemetryPoint } from "@/lib/schemas";
import { FakeVideoSource } from "./fakeVideoSource";
import { makeDetection, makeInferenceResult } from "./fakeVision";
import { makeObservation } from "./fixtures";
import { makeFakeDataSource, renderWithSource, type FakeDataSource } from "./render";
import { stubElementSize } from "./stubElementSize";

export const STARTED = Date.parse("2026-12-18T10:00:00Z");
const POLL_MS = 2_000;
const FRAME_INTERVAL_MS = 1_000;
const ANALYSED_BYTES = "the analysed jpeg";

export const READY_HEALTH: HealthResponse = {
  db: "ok",
  vision: { status: "ready", model: "grounding-dino-tiny", device: "mps" },
  publicAppUrl: "",
  lanIp: "192.168.0.6",
  certCoversLanIp: true,
  mapMode: "offline",
};

/** Renders the whole /command workspace (shell plus the three tabs) at a route. */
export function renderCommand(props: CommandProps = {}, source: FakeDataSource = makeFakeDataSource(), route = "/command") {
  return renderWithSource(
    <Routes>
      <Route path="/command" element={<Command {...props} />}>
        {commandChildRoutes}
      </Route>
    </Routes>,
    source,
    route,
  );
}

export function recentGpsPoint(overrides: Partial<TelemetryPoint> = {}): TelemetryPoint {
  return {
    capturedAt: null,
    receivedAt: new Date(STARTED).toISOString(),
    latitude: 8.4966,
    longitude: 4.5421,
    accuracyM: 12,
    headingDeg: null,
    ...overrides,
  };
}

export interface LiveCommandOptions {
  route?: string;
  withGps?: boolean;
  deviceLabel?: string | null;
  health?: HealthResponse;
  getHealth?: () => Promise<HealthResponse>;
  result?: InferenceResult;
  capture?: (target: CaptureTarget, context: unknown) => Promise<{ id: string; reviewState: "needs_review" }>;
  dataSource?: FakeDataSource;
}

/**
 * A /command workspace with a fake phone and fake AI, on fake timers. `goLive()` connects the phone
 * and runs one analysed frame through, so the stage has a real frame to show.
 */
export function setupLiveCommand({ route = "/command", withGps = false, deviceLabel = "Galaxy test", health = READY_HEALTH, getHealth, result, capture, dataSource }: LiveCommandOptions = {}) {
  vi.useFakeTimers();
  vi.setSystemTime(STARTED);
  stubElementSize(640, 360);
  const videoSource = new FakeVideoSource();
  videoSource.setResolution(1280, 720);
  const status: CaptureSessionStatus = {
    sessionId: "s-1",
    status: "paired",
    transport: "webrtc_local",
    deviceLabel,
    createdAt: new Date(STARTED).toISOString(),
    startedAt: null,
    endedAt: null,
    lastTelemetry: withGps ? recentGpsPoint() : null,
  };
  const phoneDeps: PhoneConnectionDeps = {
    createSession: vi.fn(async () => ({
      sessionId: "s-1",
      pairingUrl: "https://192.168.0.10:5173/capture/tok",
      pairingCode: "123456",
      expiresAt: new Date(STARTED + 600_000).toISOString(),
    })),
    getSession: vi.fn(async () => status),
    endSession: vi.fn(async () => ({ ...status, status: "ended" as const })),
    createViewerSource: vi.fn(() => videoSource),
    nowMs: () => Date.now(),
  };
  const analysedBlob = new Blob([ANALYSED_BYTES], { type: "image/jpeg" });
  const visionDeps = {
    getHealth: vi.fn(getHealth ?? (async () => health)),
    inferFrame: vi.fn(async () => result ?? makeInferenceResult({ detections: [makeDetection({ detectionId: "det-1" })] })),
    encodeFrame: vi.fn(async () => ({ blob: analysedBlob, width: 640, height: 360 })),
    createObjectUrl: vi.fn(() => "blob:analysed"),
    revokeObjectUrl: vi.fn(),
  };
  const captureDep = vi.fn(capture ?? (async () => ({ id: "obs-new", reviewState: "needs_review" as const })));
  const source = dataSource ?? makeFakeDataSource({ listObservations: async () => [makeObservation()] });
  const view = renderCommand({ phoneDeps, visionDeps, captureDeps: { capture: captureDep } }, source, route);

  const pass = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  const goLive = async () => {
    fireEvent.click(screen.getByRole("button", { name: "Connect phone" }));
    await pass(0);
    await pass(POLL_MS);
    videoSource.setStatus("connected");
    videoSource.frame();
    // One second of video passes, so the first frame is sent and analysed.
    videoSource.frame();
    await pass(FRAME_INTERVAL_MS);
    videoSource.frame();
    await pass(0);
    await pass(0);
  };
  return { ...view, videoSource, phoneDeps, visionDeps, captureDep, analysedBlob, pass, goLive };
}
