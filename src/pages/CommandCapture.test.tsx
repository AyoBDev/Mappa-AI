import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import type { CaptureTarget } from "@/features/observations/captureObservation";
import type { PhoneConnectionDeps } from "@/features/pairing/usePhoneConnection";
import type { CaptureSessionStatus, HealthResponse, TelemetryPoint } from "@/lib/schemas";
import { FakeVideoSource } from "@/test/fakeVideoSource";
import { fakeMap } from "@/test/fakeMaplibre";
import { makeObservation } from "@/test/fixtures";
import { makeDetection, makeInferenceResult } from "@/test/fakeVision";
import { makeFakeDataSource, renderWithSource } from "@/test/render";
import Command from "./Command";

vi.mock("maplibre-gl", async () => (await import("@/test/fakeMaplibre")).fakeMaplibreModule());
vi.mock("pmtiles", () => ({ Protocol: class { tile = vi.fn(); } }));

const STARTED = Date.parse("2026-12-18T10:00:00Z");
const POLL_MS = 2_000;
const FRAME_INTERVAL_MS = 1_000;
const ANALYSED_BYTES = "the analysed jpeg";
const HEALTH: HealthResponse = {
  db: "ok",
  vision: { status: "ready", model: "grounding-dino-tiny", device: "mps" },
  publicAppUrl: "",
  lanIp: null,
  certCoversLanIp: false,
  mapMode: "offline",
};

function recentGpsPoint(): TelemetryPoint {
  return {
    capturedAt: null,
    receivedAt: new Date(STARTED).toISOString(),
    latitude: 8.4966,
    longitude: 4.5421,
    accuracyM: 12,
    headingDeg: null,
  };
}

interface SetupOptions {
  withGps?: boolean;
  capture?: (target: CaptureTarget, context: unknown) => Promise<{ id: string; reviewState: "needs_review" }>;
}

function setup({ withGps = false, capture }: SetupOptions = {}) {
  vi.useFakeTimers();
  vi.setSystemTime(STARTED);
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
    createViewerSource: vi.fn(() => source),
    nowMs: () => Date.now(),
  };
  const analysedBlob = new Blob([ANALYSED_BYTES], { type: "image/jpeg" });
  const visionDeps = {
    getHealth: vi.fn(async () => HEALTH),
    inferFrame: vi.fn(async () => makeInferenceResult({ detections: [makeDetection({ detectionId: "det-1" })] })),
    encodeFrame: vi.fn(async () => ({ blob: analysedBlob, width: 640, height: 360 })),
    createObjectUrl: vi.fn(() => "blob:analysed"),
    revokeObjectUrl: vi.fn(),
  };
  const captureDep = vi.fn(capture ?? (async () => ({ id: "obs-new", reviewState: "needs_review" as const })));
  const dataSource = makeFakeDataSource({ listObservations: async () => [makeObservation()] });
  const view = renderWithSource(
    <Command phoneDeps={phoneDeps} visionDeps={visionDeps} captureDeps={{ capture: captureDep }} />,
    dataSource,
    "/command",
  );
  const pass = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  const goLiveWithAnalysedFrame = async () => {
    fireEvent.click(screen.getByRole("button", { name: "Connect phone" }));
    await pass(0);
    await pass(POLL_MS);
    source.setStatus("connected");
    source.frame();
    // One second of video passes, so the first frame is sent and analysed.
    source.frame();
    await pass(FRAME_INTERVAL_MS);
    source.frame();
    await pass(0);
    await pass(0);
  };
  const aiView = () => within(screen.getByText("AI view").closest("div")!.parentElement!);
  const selectPothole = () => fireEvent.click(screen.getByRole("button", { name: /pothole, model score 0.42/ }));
  const clickInDialog = async (name: string) => {
    fireEvent.click(within(screen.getByRole("dialog", { name: "Capture observation" })).getByRole("button", { name }));
    await pass(0);
  };
  return { ...view, dataSource, captureDep, analysedBlob, pass, goLiveWithAnalysedFrame, aiView, selectPothole, clickInDialog };
}

beforeEach(() => {
  fakeMap.reset();
  // jsdom has no layout, so tell the AI view it is 640 x 360 pixels (otherwise no boxes are drawn).
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe(target: Element) {
        this.callback([{ target, contentRect: { width: 640, height: 360 } } as ResizeObserverEntry], this as never);
      }
      disconnect() {}
      unobserve() {}
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Command capture", () => {
  it("keeps the panel's Capture off until something is selected", async () => {
    const page = setup();
    await page.goLiveWithAnalysedFrame();

    expect(page.aiView().getByRole("button", { name: "Capture" })).toBeDisabled();
  });

  it("saves the selected detection with the analysed frame, then shows it: list refreshed, drawer open, notice", async () => {
    const page = setup({ withGps: true });
    await page.goLiveWithAnalysedFrame();
    page.selectPothole();

    fireEvent.click(page.aiView().getByRole("button", { name: "Capture" }));
    expect(screen.getByRole("dialog", { name: "Capture observation" })).toHaveTextContent("pothole");
    expect(screen.getByText(/phone GPS/)).toBeInTheDocument();
    await page.clickInDialog("Save observation");

    const [target, context] = page.captureDep.mock.calls[0] as unknown as [CaptureTarget, Record<string, unknown>];
    expect(target.blob).toBe(page.analysedBlob);
    expect(target.detectionId).toBe("det-1");
    expect(target.inferenceId).toBe("inf-1");
    expect(target.frameTimestamp).toBe("2026-12-18T10:00:00.000Z");
    expect(context).toMatchObject({ captureSessionId: "s-1" });
    expect(context.manualLocation).toBeUndefined();
    expect(page.dataSource.listObservations).toHaveBeenCalledTimes(2);
    expect(page.dataSource.getObservation).toHaveBeenCalledWith("obs-new");
    expect(screen.queryByRole("dialog", { name: "Capture observation" })).toBeNull();
    expect(screen.getByText("Saved · needs review")).toBeInTheDocument();
  });

  it("captures the whole frame when that is selected", async () => {
    const page = setup({ withGps: true });
    await page.goLiveWithAnalysedFrame();
    fireEvent.click(page.aiView().getByRole("button", { name: "Select whole frame" }));

    fireEvent.click(page.aiView().getByRole("button", { name: "Capture" }));
    await page.clickInDialog("Save observation");

    expect((page.captureDep.mock.calls[0][0] as CaptureTarget).detectionId).toBeNull();
  });

  it("captures from a timeline row", async () => {
    const page = setup({ withGps: true });
    await page.goLiveWithAnalysedFrame();
    const timeline = within(screen.getByText("Event timeline").closest(".rounded-card") as HTMLElement);

    fireEvent.click(timeline.getByRole("button", { name: "Capture" }));
    await page.clickInDialog("Save observation");

    const target = page.captureDep.mock.calls[0][0] as CaptureTarget;
    expect(target.detectionId).toBe("det-1");
    expect(target.blob).toBe(page.analysedBlob);
  });

  it("without recent GPS, lets the operator pick a place on the map and labels it MANUAL LOCATION", async () => {
    const page = setup({ withGps: false });
    await page.goLiveWithAnalysedFrame();
    page.selectPothole();
    fireEvent.click(page.aiView().getByRole("button", { name: "Capture" }));

    expect(screen.getByRole("button", { name: "Save without location" })).toBeInTheDocument();
    await page.clickInDialog("Pick location on map");
    expect(screen.queryByRole("dialog", { name: "Capture observation" })).toBeNull();
    expect(screen.getByText("Click the map to choose where this was seen")).toBeInTheDocument();
    act(() => fakeMap.emit("click", { lngLat: { lng: 4.55, lat: 8.5 } }));

    expect(within(screen.getByRole("dialog", { name: "Capture observation" })).getByText("MANUAL LOCATION")).toBeInTheDocument();
    await page.clickInDialog("Save with manual location");
    expect(page.captureDep.mock.calls[0][1]).toMatchObject({ manualLocation: { latitude: 8.5, longitude: 4.55 } });
  });

  it("can save without any location", async () => {
    const page = setup({ withGps: false });
    await page.goLiveWithAnalysedFrame();
    page.selectPothole();
    fireEvent.click(page.aiView().getByRole("button", { name: "Capture" }));

    await page.clickInDialog("Save without location");

    expect((page.captureDep.mock.calls[0][1] as Record<string, unknown>).manualLocation).toBeUndefined();
  });

  it("on failure says Not saved with the reason and adds no pin, no list refresh and no drawer", async () => {
    const page = setup({
      withGps: true,
      capture: async () => {
        throw new ApiError("network_error", "Could not reach the Mappa server.", 0);
      },
    });
    await page.goLiveWithAnalysedFrame();
    page.selectPothole();
    fireEvent.click(page.aiView().getByRole("button", { name: "Capture" }));

    await page.clickInDialog("Save observation");

    expect(screen.getByRole("dialog", { name: "Capture observation" })).toHaveTextContent("Not saved: Could not reach the Mappa server.");
    expect(page.dataSource.listObservations).toHaveBeenCalledTimes(1);
    expect(page.dataSource.getObservation).not.toHaveBeenCalled();
    expect(screen.queryByText("Saved · needs review")).toBeNull();
  });

  it("cancelling closes the dialog and saves nothing", async () => {
    const page = setup({ withGps: true });
    await page.goLiveWithAnalysedFrame();
    page.selectPothole();
    fireEvent.click(page.aiView().getByRole("button", { name: "Capture" }));

    await page.clickInDialog("Cancel");

    expect(screen.queryByRole("dialog", { name: "Capture observation" })).toBeNull();
    expect(page.captureDep).not.toHaveBeenCalled();
  });
});
