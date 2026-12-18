import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PhoneConnectionDeps } from "@/features/pairing/usePhoneConnection";
import type { CaptureSessionStatus, HealthResponse } from "@/lib/schemas";
import { FakeVideoSource } from "@/test/fakeVideoSource";
import { makeDetection, makeInferenceResult } from "@/test/fakeVision";
import { makeFakeDataSource, renderWithSource } from "@/test/render";
import { makeObservation } from "@/test/fixtures";
import Command from "./Command";

vi.mock("maplibre-gl", async () => (await import("@/test/fakeMaplibre")).fakeMaplibreModule());
vi.mock("pmtiles", () => ({ Protocol: class { tile = vi.fn(); } }));

const STARTED = Date.parse("2026-12-18T10:00:00Z");
const FRAME_INTERVAL_MS = 1_000;
const CLIP_SESSION_ID = "clip-1";
const HEALTH: HealthResponse = {
  db: "ok",
  vision: { status: "ready", model: "grounding-dino-tiny", device: "mps" },
  publicAppUrl: "",
  lanIp: null,
  certCoversLanIp: false,
  mapMode: "offline",
};

function clipStatus(): CaptureSessionStatus {
  return {
    sessionId: CLIP_SESSION_ID,
    status: "paired",
    transport: "prerecorded",
    deviceLabel: "Prerecorded clip",
    createdAt: new Date(STARTED).toISOString(),
    startedAt: new Date(STARTED).toISOString(),
    endedAt: null,
    lastTelemetry: null,
  };
}

function setup({ clipIsAvailable = true, route = "/command" } = {}) {
  vi.useFakeTimers();
  vi.setSystemTime(STARTED);
  const clip = new FakeVideoSource("prerecorded");
  clip.setResolution(1280, 720);
  const phoneDeps: PhoneConnectionDeps = {
    createSession: vi.fn(),
    getSession: vi.fn(async () => clipStatus()),
    endSession: vi.fn(async () => ({ ...clipStatus(), status: "ended" as const })),
    createViewerSource: vi.fn(() => new FakeVideoSource()),
    isClipAvailable: vi.fn(async () => clipIsAvailable),
    createClipSession: vi.fn(async () => clipStatus()),
    createClipSource: vi.fn(() => clip),
    nowMs: () => Date.now(),
  };
  const visionDeps = {
    getHealth: vi.fn(async () => HEALTH),
    inferFrame: vi.fn(async () => makeInferenceResult({ detections: [makeDetection({ detectionId: "det-1" })] })),
    encodeFrame: vi.fn(async () => ({ blob: new Blob(["jpeg"], { type: "image/jpeg" }), width: 640, height: 360 })),
    createObjectUrl: vi.fn(() => "blob:analysed"),
    revokeObjectUrl: vi.fn(),
  };
  const dataSource = makeFakeDataSource({ listObservations: async () => [makeObservation()] });
  renderWithSource(<Command phoneDeps={phoneDeps} visionDeps={visionDeps} />, dataSource, route);
  const pass = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  return { clip, phoneDeps, visionDeps, pass };
}

afterEach(() => vi.useRealTimers());

describe("the Command page with the prerecorded clip", () => {
  it("offers the clip, and analyses its frames with the real model under the clip's session", async () => {
    const { clip, visionDeps, pass } = setup();
    await pass(0);

    fireEvent.click(screen.getByRole("button", { name: "Use prerecorded clip" }));
    await pass(0);
    clip.setStatus("connected");
    clip.frame();
    clip.frame();
    await pass(FRAME_INTERVAL_MS);
    clip.frame();
    await pass(0);

    expect(visionDeps.inferFrame).toHaveBeenCalledWith(
      expect.any(Blob),
      expect.objectContaining({ captureSessionId: CLIP_SESSION_ID }),
    );
  });

  it("labels the clip on screen and never says LIVE", async () => {
    const { clip, pass } = setup();
    await pass(0);
    fireEvent.click(screen.getByRole("button", { name: "Use prerecorded clip" }));
    await pass(0);
    clip.setStatus("connected");
    clip.frame();
    await pass(0);

    expect(screen.getAllByText("PRERECORDED DEMO CLIP").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("status", { name: "Stream: CLIP PLAYING" }).length).toBeGreaterThan(0);
    expect(screen.queryByText("LIVE")).toBeNull();
  });

  it("disables the clip option and says how to add one when the clip is missing", async () => {
    const { pass } = setup({ clipIsAvailable: false });
    await pass(0);

    expect(screen.getByRole("button", { name: "Use prerecorded clip" })).toBeDisabled();
    expect(screen.getByText("Add a real clip at public/demo/clip.mp4")).toBeInTheDocument();
  });

  it("starts the clip by itself when opened from the demo page", async () => {
    const { phoneDeps, pass } = setup({ route: "/command?source=clip" });
    await pass(0);
    await pass(0);

    expect(phoneDeps.createClipSession).toHaveBeenCalledOnce();
    expect(screen.getAllByText("PRERECORDED DEMO CLIP").length).toBeGreaterThan(0);
  });

  it("does not start the clip from the demo link when the clip is missing", async () => {
    const { phoneDeps, pass } = setup({ clipIsAvailable: false, route: "/command?source=clip" });
    await pass(0);
    await pass(0);

    expect(phoneDeps.createClipSession).not.toHaveBeenCalled();
  });
});
