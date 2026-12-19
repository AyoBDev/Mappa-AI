import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LiveVisionDeps } from "@/features/vision/useLiveVision";
import type { PhoneConnectionDeps } from "@/features/pairing/usePhoneConnection";
import { ApiError } from "@/lib/api";
import type { CaptureSessionStatus, HealthResponse } from "@/lib/schemas";
import { FakeVideoSource } from "@/test/fakeVideoSource";
import { fakeMap } from "@/test/fakeMaplibre";
import { makeObservation } from "@/test/fixtures";
import { makeDetection, makeInferenceResult } from "@/test/fakeVision";
import { renderCommand } from "@/test/commandHarness";
import { makeFakeDataSource } from "@/test/render";
import { stubElementSize } from "@/test/stubElementSize";

vi.mock("maplibre-gl", async () => (await import("@/test/fakeMaplibre")).fakeMaplibreModule());
vi.mock("pmtiles", () => ({ Protocol: class { tile = vi.fn(); } }));

const STARTED = Date.parse("2026-12-18T10:00:00Z");
const POLL_MS = 2_000;
const FRAME_INTERVAL_MS = 1_000;
const NETWORK_ERROR = new ApiError("network_error", "Could not reach the Mappa server.", 0);

function health(status: HealthResponse["vision"]["status"]): HealthResponse {
  return {
    db: "ok",
    vision: { status, model: "grounding-dino-tiny", device: "mps" },
    publicAppUrl: "",
    lanIp: null,
    certCoversLanIp: false,
    mapMode: "offline",
  };
}

function setup(visionOverrides: Partial<LiveVisionDeps> = {}) {
  vi.useFakeTimers();
  vi.setSystemTime(STARTED);
  // jsdom has no layout: tell the stage it is 640 x 360 pixels, or no boxes are drawn.
  stubElementSize(640, 360);
  const source = new FakeVideoSource();
  source.setResolution(1280, 720);
  const status: CaptureSessionStatus = {
    sessionId: "s-1",
    status: "paired",
    transport: "webrtc_local",
    deviceLabel: "Galaxy test",
    createdAt: new Date(STARTED).toISOString(),
    startedAt: null,
    endedAt: null,
    lastTelemetry: null,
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
    createViewerSource: vi.fn(() => source),
    nowMs: () => Date.now(),
  };
  const visionDeps: Partial<LiveVisionDeps> = {
    getHealth: vi.fn(async () => health("ready")),
    inferFrame: vi.fn(async () => makeInferenceResult()),
    encodeFrame: vi.fn(async () => ({ blob: new Blob(["jpeg"], { type: "image/jpeg" }), width: 640, height: 360 })),
    createObjectUrl: vi.fn(() => "blob:analysed"),
    revokeObjectUrl: vi.fn(),
    ...visionOverrides,
  };
  const dataSource = makeFakeDataSource({ listObservations: async () => [makeObservation()] });
  const view = renderCommand({ phoneDeps, visionDeps }, dataSource, "/command");
  const pass = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  /** Pair the phone and let video frames arrive, so the stream is really LIVE. */
  const goLive = async () => {
    fireEvent.click(screen.getByRole("button", { name: "Connect phone" }));
    await pass(0);
    await pass(POLL_MS);
    source.setStatus("connected");
    source.frame();
  };
  /** One second passes with a decoded video frame in it, like a camera that keeps sending. */
  const secondOfVideo = async () => {
    source.frame();
    await pass(FRAME_INTERVAL_MS);
    source.frame();
  };
  return { ...view, source, visionDeps, phoneDeps, pass, goLive, secondOfVideo, dataSource };
}

beforeEach(() => fakeMap.reset());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Command live AI", () => {
  it("shows the model's real status in the header", async () => {
    const page = setup();
    await page.pass(0);

    expect(screen.getByRole("status", { name: "AI: AI VISION READY" })).toBeInTheDocument();
  });

  it("shows AI VISION OFFLINE when the model cannot be reached, never READY", async () => {
    const page = setup({
      getHealth: vi.fn(async () => {
        throw NETWORK_ERROR;
      }),
    });
    await page.pass(0);

    expect(screen.getByRole("status", { name: "AI: AI VISION OFFLINE" })).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "AI: AI VISION READY" })).toBeNull();
  });

  it("shows AI VISION OFFLINE when the model failed to load", async () => {
    const page = setup({ getHealth: vi.fn(async () => ({ ...health("error"), vision: { ...health("error").vision, reason: "OSError: no weights" } })) });
    await page.pass(0);

    expect(screen.getByRole("status", { name: "AI: AI VISION OFFLINE" })).toBeInTheDocument();
    expect(screen.getByText("OSError: no weights")).toBeInTheDocument();
  });

  it("analyses nothing, and says so, before a stream is running", async () => {
    const page = setup();
    await page.pass(FRAME_INTERVAL_MS * 3);

    expect(page.visionDeps.inferFrame).not.toHaveBeenCalled();
    expect(screen.getAllByText(/No phone connected/).length).toBeGreaterThan(0);
    expect(screen.queryByRole("img", { name: "Analysed frame" })).toBeNull();
  });

  it("shows the boxes the model returned on the analysed frame, and the event in the timeline", async () => {
    const page = setup();
    await page.goLive();

    await page.secondOfVideo();

    expect(page.visionDeps.inferFrame).toHaveBeenCalledWith(
      expect.any(Blob),
      expect.objectContaining({ domainPackId: "government", captureSessionId: "s-1" }),
    );
    expect(screen.getByRole("img", { name: "Analysed frame" })).toHaveAttribute("src", "blob:analysed");
    expect(screen.getByText("INF-1 · 640 ms · analysed 0.0 s ago")).toBeInTheDocument();
    // Honesty rule 2: the model and device are on every AI result, not only in the header.
    expect(screen.getByText("Model grounding-dino-tiny · mps · scores are model scores, not probabilities")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Looking for: pothole, street light · Road users: person, car, truck, bus, motorcycle, tricycle",
      ),
    ).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Event timeline" })).getByText(/model score 0\.42/)).toBeInTheDocument();
  });

  it("says no supported detections when the model returned none", async () => {
    const page = setup({ inferFrame: vi.fn(async () => makeInferenceResult({ detections: [] })) });
    await page.goLive();

    await page.secondOfVideo();

    expect(screen.getByText("No supported detections on this analysed frame")).toBeInTheDocument();
  });

  it("shows an unclassified span as the model gave it", async () => {
    const detection = makeDetection({ label: "road (unclassified)", classKey: "unmapped" });
    const page = setup({ inferFrame: vi.fn(async () => makeInferenceResult({ detections: [detection] })) });
    await page.goLive();

    await page.secondOfVideo();

    expect(screen.getAllByText(/road \(unclassified\)/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/pothole · /)).toBeNull();
  });

  it("goes AI VISION OFFLINE when the server stops mid-stream while the video stays LIVE", async () => {
    const inferFrame = vi
      .fn<LiveVisionDeps["inferFrame"]>()
      .mockResolvedValueOnce(makeInferenceResult())
      .mockRejectedValue(NETWORK_ERROR);
    const page = setup({ inferFrame });
    await page.goLive();
    await page.secondOfVideo();

    await page.secondOfVideo();

    expect(screen.getByRole("status", { name: "AI: AI VISION OFFLINE" })).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Stream: LIVE" })).toBeInTheDocument();
    expect(page.source.stop).not.toHaveBeenCalled();
    expect(screen.getByTestId("live-inset").querySelector("video")).not.toBeNull();
  });

  it("recovers by itself when the server comes back", async () => {
    const inferFrame = vi
      .fn<LiveVisionDeps["inferFrame"]>()
      .mockRejectedValueOnce(NETWORK_ERROR)
      .mockResolvedValue(makeInferenceResult());
    const page = setup({ inferFrame });
    await page.goLive();
    await page.secondOfVideo();
    expect(screen.getByRole("status", { name: "AI: AI VISION OFFLINE" })).toBeInTheDocument();

    await page.secondOfVideo();

    expect(screen.getByRole("status", { name: "AI: AI VISION READY" })).toBeInTheDocument();
  });

  it("uses the newly chosen domain from the next frame on", async () => {
    const page = setup();
    await page.goLive();
    await page.secondOfVideo();

    fireEvent.change(screen.getByRole("combobox", { name: "Active domain pack" }), { target: { value: "insurance" } });
    await page.secondOfVideo();

    expect(page.visionDeps.inferFrame).toHaveBeenLastCalledWith(
      expect.any(Blob),
      expect.objectContaining({ domainPackId: "insurance" }),
    );
  });

  it("stops analysing when the stream goes quiet, so a frozen picture is never analysed", async () => {
    const page = setup();
    await page.goLive();
    await page.secondOfVideo();
    const callsWhileLive = (page.visionDeps.inferFrame as ReturnType<typeof vi.fn>).mock.calls.length;

    // Half a second at a time, so React re-renders as the stream goes stale (one big step would batch it).
    for (let step = 0; step < 10; step += 1) await page.pass(500);
    const callsWhenStale = (page.visionDeps.inferFrame as ReturnType<typeof vi.fn>).mock.calls.length;
    for (let step = 0; step < 10; step += 1) await page.pass(500);

    expect(callsWhenStale).toBeLessThanOrEqual(callsWhileLive + 2);
    expect((page.visionDeps.inferFrame as ReturnType<typeof vi.fn>).mock.calls.length).toBe(callsWhenStale);
  });
});
