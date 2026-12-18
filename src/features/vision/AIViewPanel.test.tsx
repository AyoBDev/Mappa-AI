import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeDetection, makeInferenceResult } from "@/test/fakeVision";
import { AIViewPanel, WHOLE_FRAME } from "./AIViewPanel";
import type { AIStatus, AnalysedFrame } from "./useLiveVision";

const ANALYSED_AT_MS = 1_000_000;
const NOW_MS = ANALYSED_AT_MS + 1200;

function makeFrame(overrides: Partial<AnalysedFrame> = {}): AnalysedFrame {
  return {
    blob: new Blob(["jpeg"], { type: "image/jpeg" }),
    objectUrl: "blob:frame-1",
    width: 640,
    height: 360,
    result: makeInferenceResult(),
    analysedAt: ANALYSED_AT_MS,
    ...overrides,
  };
}

function renderPanel(props: Partial<React.ComponentProps<typeof AIViewPanel>> = {}) {
  const onSelect = vi.fn();
  const view = render(
    <AIViewPanel
      frame={makeFrame()}
      status={"ready" as AIStatus}
      reason={null}
      promptPhrases={["pothole", "cracked road"]}
      nowMs={NOW_MS}
      selectedId={null}
      onSelect={onSelect}
      onRetry={() => {}}
      {...props}
    />,
  );
  return { ...view, onSelect };
}

beforeEach(() => {
  // jsdom has no layout, so tell the panel it is 640 x 360 pixels.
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
  vi.unstubAllGlobals();
});

describe("AIViewPanel with an analysed frame", () => {
  it("shows the analysed frame, not live video", () => {
    renderPanel();

    expect(screen.getByRole("img", { name: "Analysed frame" })).toHaveAttribute("src", "blob:frame-1");
    expect(document.querySelector("video")).toBeNull();
  });

  it("captions how long ago it was analysed, how long the model took, and which model and device", () => {
    renderPanel();

    expect(screen.getByText("Analysed 1.2 s ago · 640 ms · grounding-dino-tiny · mps")).toBeInTheDocument();
  });

  it("lists what the active pack is looking for", () => {
    renderPanel();

    expect(screen.getByText("Looking for: pothole, cracked road")).toBeInTheDocument();
  });

  it("draws the boxes when the first frame arrives after the panel was already on screen", () => {
    // Real life: the panel starts empty, and the frame (with its stage element) appears later.
    const view = renderPanel({ frame: null });

    view.rerender(
      <AIViewPanel
        frame={makeFrame()}
        status={"ready" as AIStatus}
        reason={null}
        promptPhrases={["pothole"]}
        nowMs={NOW_MS}
        selectedId={null}
        onSelect={() => {}}
        onRetry={() => {}}
      />,
    );

    expect(screen.getByRole("button", { name: /pothole, model score 0\.42/ })).toBeInTheDocument();
  });

  it("adds the road users to the looking-for line", () => {
    renderPanel({ roadUserPhrases: ["person", "car", "truck"] });

    expect(
      screen.getByText("Looking for: pothole, cracked road · Road users: person, car, truck"),
    ).toBeInTheDocument();
  });

  it("shows only the pack phrases when there are no road-user phrases", () => {
    renderPanel({ roadUserPhrases: [] });

    expect(screen.getByText("Looking for: pothole, cracked road")).toBeInTheDocument();
  });

  it("labels a person detection by type with its model score and nothing else", () => {
    const person = makeDetection({
      detectionId: "det-person",
      label: "person",
      classKey: "person_present",
      score: 0.64,
    });
    renderPanel({ frame: makeFrame({ result: makeInferenceResult({ detections: [person] }) }) });

    const box = screen.getByRole("button", { name: "person, model score 0.64" });

    expect(box).toHaveTextContent(/^person · 0\.64$/);
    expect(box.getAttribute("aria-label")).not.toMatch(/\bid\b|track|#\d/i);
  });

  it("draws a box and a chip with the label and model score for each detection", () => {
    renderPanel();

    const box = screen.getByRole("button", { name: /pothole, model score 0\.42/ });
    expect(box).toHaveTextContent("pothole · 0.42");
  });

  it("puts the box where the model found it, letterboxed inside the panel", () => {
    renderPanel();

    const box = screen.getByRole("button", { name: /pothole, model score 0\.42/ });
    // 640x360 frame in a 640x360 panel: box x 0.25, y 0.25, 0.5 x 0.5.
    expect(box).toHaveStyle({ left: "160px", top: "90px", width: "320px", height: "180px" });
  });

  it("selects a detection when its box is clicked", () => {
    const { onSelect } = renderPanel();

    fireEvent.click(screen.getByRole("button", { name: /pothole, model score 0\.42/ }));

    expect(onSelect).toHaveBeenCalledWith("det-1");
  });

  it("marks the selected box", () => {
    renderPanel({ selectedId: "det-1" });

    expect(screen.getByRole("button", { name: /pothole, model score 0\.42/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("lets the person select the whole frame instead", () => {
    const { onSelect } = renderPanel();

    fireEvent.click(screen.getByRole("button", { name: "Select whole frame" }));

    expect(onSelect).toHaveBeenCalledWith(WHOLE_FRAME);
  });

  it("keeps Capture off until a detection or the whole frame is selected", () => {
    renderPanel({ onCapture: vi.fn(), selectedId: null });

    expect(screen.getByRole("button", { name: "Capture" })).toBeDisabled();
  });

  it("captures the selected detection", () => {
    const onCapture = vi.fn();
    renderPanel({ onCapture, selectedId: "det-1" });

    fireEvent.click(screen.getByRole("button", { name: "Capture" }));

    expect(onCapture).toHaveBeenCalledTimes(1);
  });

  it("captures the whole frame when that is selected", () => {
    const onCapture = vi.fn();
    renderPanel({ onCapture, selectedId: WHOLE_FRAME });

    expect(screen.getByRole("button", { name: "Capture" })).toBeEnabled();
  });

  it("keeps Capture off when there is no analysed frame", () => {
    renderPanel({ onCapture: vi.fn(), frame: null, selectedId: WHOLE_FRAME });

    expect(screen.getByRole("button", { name: "Capture" })).toBeDisabled();
  });

  it("shows an unclassified label as the server gave it, never upgraded", () => {
    const detection = makeDetection({ label: "road (unclassified)", classKey: "unmapped" });
    renderPanel({
      frame: makeFrame({ result: makeInferenceResult({ detections: [detection] }) }),
      promptPhrases: ["road"],
    });

    expect(screen.getByRole("button", { name: /road \(unclassified\), model score 0\.42/ })).toBeInTheDocument();
    expect(screen.queryByText(/pothole/)).toBeNull();
  });

  it("does not draw a box the frame cannot contain", () => {
    const bad = makeDetection({ detectionId: "bad", bbox: { x: 0.8, y: 0.2, width: 1.5, height: 0.2 } });
    renderPanel({ frame: makeFrame({ result: makeInferenceResult({ detections: [bad, makeDetection()] }) }) });

    expect(screen.getAllByRole("button", { name: /model score/ })).toHaveLength(1);
  });

  it("calls the score a model score, never a probability or confidence", () => {
    renderPanel();

    expect(screen.queryByText(/probabilit/i)).toBeNull();
    expect(screen.queryByText(/confidence/i)).toBeNull();
  });
});

describe("AIViewPanel with nothing to show", () => {
  it("says no supported detections on an empty result, and never that the scene is safe", () => {
    renderPanel({ frame: makeFrame({ result: makeInferenceResult({ detections: [] }) }) });

    expect(screen.getByText("No supported detections on this analysed frame")).toBeInTheDocument();
    expect(screen.queryByText(/safe/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /model score/ })).toBeNull();
  });

  it("explains that nothing is analysed before any frame", () => {
    renderPanel({ frame: null });

    expect(screen.getByText("Nothing is analysed until a video stream is running.")).toBeInTheDocument();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("shows AI VISION NOT CONFIGURED and no boxes when there is no model", () => {
    renderPanel({ status: "not_configured", frame: makeFrame({ result: makeInferenceResult({ status: "not_configured", detections: [] }) }) });

    expect(screen.getByRole("status", { name: "AI: AI VISION NOT CONFIGURED" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /model score/ })).toBeNull();
  });

  it("keeps showing the last analysed frame and says the model is offline", () => {
    const onRetry = vi.fn();
    renderPanel({ status: "offline", onRetry });

    expect(screen.getByRole("status", { name: "AI: AI VISION OFFLINE" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalled();
  });
});
