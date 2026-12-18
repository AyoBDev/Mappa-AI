import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { TimelineEvent } from "./useLiveVision";
import { EventTimeline, MAX_TIMELINE_ROWS } from "./EventTimeline";

function makeEvent(overrides: Partial<TimelineEvent> = {}): TimelineEvent {
  return {
    id: "inf-1:det-1",
    inferenceId: "inf-1",
    detectionId: "det-1",
    label: "pothole",
    score: 0.42,
    frameTimestamp: "2026-12-18T10:00:05.000Z",
    hasLocation: true,
    modelName: "grounding-dino-tiny",
    ...overrides,
  };
}

function numbered(count: number, label: (index: number) => string): TimelineEvent[] {
  return Array.from({ length: count }, (_value, index) =>
    makeEvent({ id: `inf-${index}:det`, detectionId: `det-${index}`, label: label(index) }),
  );
}

describe("EventTimeline", () => {
  it("says there is nothing yet when there are no events", () => {
    render(<EventTimeline events={[]} />);

    expect(screen.getByText("No events yet.")).toBeInTheDocument();
  });

  it("shows the label, the model score, the location and the model on each row", () => {
    render(<EventTimeline events={[makeEvent()]} />);

    const row = screen.getByRole("listitem");
    expect(row).toHaveTextContent("pothole");
    expect(row).toHaveTextContent("model score 0.42");
    expect(row).toHaveTextContent("Location yes");
    expect(row).toHaveTextContent("grounding-dino-tiny");
    expect(row).toHaveTextContent(/\d\d:\d\d:\d\d/);
  });

  it("says when there was no location", () => {
    render(<EventTimeline events={[makeEvent({ hasLocation: false })]} />);

    expect(screen.getByRole("listitem")).toHaveTextContent("Location no");
  });

  it("collapses consecutive identical labels into one row with a count", () => {
    const events = [
      makeEvent({ id: "c", label: "pothole", score: 0.5 }),
      makeEvent({ id: "b", label: "pothole", score: 0.4 }),
      makeEvent({ id: "a", label: "pothole", score: 0.3 }),
      makeEvent({ id: "z", label: "water on road" }),
    ];
    render(<EventTimeline events={events} />);

    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("pothole");
    expect(rows[0]).toHaveTextContent("×3");
    expect(rows[0]).toHaveTextContent("model score 0.50");
    expect(rows[1]).not.toHaveTextContent("×");
  });

  it("does not collapse a label that comes back after a different one", () => {
    const events = [
      makeEvent({ id: "3", label: "pothole" }),
      makeEvent({ id: "2", label: "water on road" }),
      makeEvent({ id: "1", label: "pothole" }),
    ];
    render(<EventTimeline events={events} />);

    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("shows at most 50 rows", () => {
    render(<EventTimeline events={numbered(MAX_TIMELINE_ROWS + 20, (index) => `label ${index}`)} />);

    expect(screen.getAllByRole("listitem")).toHaveLength(MAX_TIMELINE_ROWS);
  });

  it("shows an unclassified label exactly as the server gave it", () => {
    render(<EventTimeline events={[makeEvent({ label: "road (unclassified)" })]} />);

    expect(screen.getByRole("listitem")).toHaveTextContent("road (unclassified)");
  });

  it("calls the score a model score, never a probability or confidence", () => {
    render(<EventTimeline events={numbered(3, (index) => `label ${index}`)} />);

    expect(screen.queryByText(/probabilit/i)).toBeNull();
    expect(screen.queryByText(/confidence/i)).toBeNull();
    expect(screen.getAllByText(/model score/)).toHaveLength(3);
  });

  it("keeps Capture off until capture exists", () => {
    render(<EventTimeline events={[makeEvent()]} />);

    expect(screen.getByRole("button", { name: "Capture" })).toBeDisabled();
  });
});
