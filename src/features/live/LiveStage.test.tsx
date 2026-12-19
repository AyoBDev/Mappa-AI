import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WHOLE_FRAME } from "@/features/vision/AIViewPanel";
import type { AnalysedFrame } from "@/features/vision/useLiveVision";
import { makeDetection, makeInferenceResult } from "@/test/fakeVision";
import { stubElementSize } from "@/test/stubElementSize";
import { LiveStage } from "./LiveStage";

const NOW = 1_000_000;

function analysedFrame(overrides: Partial<AnalysedFrame> = {}): AnalysedFrame {
  return {
    blob: new Blob(["jpeg"]),
    objectUrl: "blob:analysed",
    width: 640,
    height: 360,
    result: makeInferenceResult({
      inferenceMs: 640,
      detections: [
        makeDetection({ detectionId: "det-pothole", label: "possible pothole", classKey: "pothole_key", score: 0.43 }),
        makeDetection({ detectionId: "det-road", label: "road (unclassified)", classKey: "road_key", score: 0.44, bbox: { x: 0, y: 0.5, width: 1, height: 0.5 } }),
      ],
    }),
    analysedAt: NOW - 2_400,
    ...overrides,
  };
}

function setup(props: Partial<React.ComponentProps<typeof LiveStage>> = {}) {
  const video = document.createElement("video");
  const onSelect = vi.fn();
  const onResume = vi.fn();
  const view = render(
    <LiveStage
      frame={analysedFrame()}
      held={false}
      selectedId={WHOLE_FRAME}
      onSelect={onSelect}
      onResume={onResume}
      videoElement={video}
      streamPill="live"
      sessionCode="123456"
      deviceName="Galaxy test"
      nowMs={NOW}
      {...props}
    />,
  );
  return { ...view, video, onSelect, onResume };
}

beforeEach(() => stubElementSize(640, 360));
afterEach(() => vi.unstubAllGlobals());

describe("LiveStage with an analysed frame", () => {
  it("names each box by the model's class key, and shows the inference id and timing on the chip", () => {
    setup({ frame: analysedFrame({ result: makeInferenceResult({ inferenceId: "inf-8821abcdef", inferenceMs: 42, detections: [makeDetection({ classKey: "pothole_key" })] }) }) });
    expect(screen.getByText(/pothole_key · 0\.42/)).toBeInTheDocument();
    expect(screen.getByText(/INF-8821ABCD · 42 ms/)).toBeInTheDocument();
  });

  it("shows the analysed frame on the stage with the model's boxes drawn on it", () => {
    setup();
    const stage = screen.getByTestId("live-stage");
    expect(within(stage).getByRole("img", { name: "Analysed frame" })).toHaveAttribute("src", "blob:analysed");
    expect(within(stage).getByRole("button", { name: "pothole_key, model score 0.43" })).toBeInTheDocument();
    expect(within(stage).getByRole("button", { name: "road_key, model score 0.44" })).toBeInTheDocument();
  });

  it("labels each box with the app's honest label and score, never a class key", () => {
    setup();
    const stage = screen.getByTestId("live-stage");
    expect(within(stage).getByText("pothole_key · 0.43")).toBeInTheDocument();
    expect(stage).not.toHaveTextContent("road_pothole");
  });

  it("puts the live video in the inset, marked LIVE", () => {
    const { video } = setup();
    const inset = screen.getByTestId("live-inset");
    expect(inset).toContainElement(video);
    expect(within(inset).getByRole("status", { name: /LIVE/ })).toHaveTextContent("LIVE");
    expect(screen.getByTestId("live-stage")).not.toContainElement(video);
  });

  it("does not say LIVE on the inset while the stream is only connecting", () => {
    setup({ streamPill: "connecting" });
    expect(screen.getByTestId("live-inset")).not.toHaveTextContent(/^LIVE$/);
    expect(within(screen.getByTestId("live-inset")).getByRole("status")).toHaveTextContent("CONNECTING");
  });

  it("swaps stage and inset with the toggle: live video on the stage and no boxes at all", () => {
    const { video } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Live video" }));

    expect(screen.getByTestId("live-stage")).toContainElement(video);
    expect(screen.queryByRole("button", { name: /model score/ })).toBeNull();
    expect(within(screen.getByTestId("live-inset")).getByRole("img", { name: "Analysed frame" })).toBeInTheDocument();
    expect(within(screen.getByTestId("live-inset")).queryByRole("button")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "AI frame" }));
    expect(screen.getByTestId("live-inset")).toContainElement(video);
    expect(screen.getByRole("button", { name: /pothole_key, model score/ })).toBeInTheDocument();
  });

  it("selects a detection when its box is clicked", () => {
    const { onSelect } = setup();
    fireEvent.click(screen.getByRole("button", { name: "pothole_key, model score 0.43" }));
    expect(onSelect).toHaveBeenCalledWith("det-pothole");
  });

  it("marks the selected box as pressed", () => {
    setup({ selectedId: "det-pothole" });
    expect(screen.getByRole("button", { name: "pothole_key, model score 0.43" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "road_key, model score 0.44" })).toHaveAttribute("aria-pressed", "false");
  });

  it("says plainly when the model found nothing, never that the scene is safe", () => {
    setup({ frame: analysedFrame({ result: makeInferenceResult({ detections: [] }) }) });
    expect(screen.getByText("No supported detections on this analysed frame")).toBeInTheDocument();
    expect(screen.queryByText(/safe/i)).toBeNull();
  });
});

describe("LiveStage overlay chips", () => {
  it("shows the session code and device, and the real inference time and age", () => {
    setup();
    expect(screen.getByText("SESSION 123456 · Galaxy test")).toBeInTheDocument();
    expect(screen.getByText("INF-1 · 640 ms · analysed 2.4 s ago")).toBeInTheDocument();
  });

  it("leaves the code out when it is not known, and never makes one up", () => {
    setup({ sessionCode: null });
    expect(screen.getByText("SESSION · Galaxy test")).toBeInTheDocument();
  });

  it("says the stage is on hold, with a way back, once a detection was chosen", () => {
    const { onResume } = setup({ held: true, selectedId: "det-pothole" });
    expect(screen.getByText(/holding this frame/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Resume live analysis" }));
    expect(onResume).toHaveBeenCalled();
  });
});

describe("LiveStage before the first analysed frame", () => {
  it("shows the live video full size with the waiting text, and no inset or boxes", () => {
    const { video } = setup({ frame: null });
    expect(screen.getByTestId("live-stage")).toContainElement(video);
    expect(screen.getByText("Waiting for the first analysed frame…")).toBeInTheDocument();
    expect(screen.queryByTestId("live-inset")).toBeNull();
    expect(screen.queryByRole("button", { name: /model score/ })).toBeNull();
  });

  it("has no AI chip, because nothing has been analysed", () => {
    setup({ frame: null });
    expect(screen.queryByText(/^AI ·/)).toBeNull();
  });
});
