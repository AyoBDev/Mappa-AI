import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { TimelineEvent } from "./useLiveVision";
import { EventTimeline } from "./EventTimeline";

function numbered(count: number): TimelineEvent[] {
  return Array.from({ length: count }, (_value, index) => ({
    id: `inf-${index}:det`,
    inferenceId: `inf-${index}`,
    detectionId: `det-${index}`,
    label: `thing ${index}`,
    score: 0.42,
    frameTimestamp: "2026-12-18T10:00:05.000Z",
    hasLocation: true,
    modelName: "grounding-dino-tiny",
    frameBlob: new Blob(["jpeg"]),
  }));
}

describe("EventTimeline collapsed", () => {
  it("is a named region", () => {
    render(<EventTimeline events={numbered(1)} />);
    expect(screen.getByRole("region", { name: "Event timeline" })).toBeInTheDocument();
  });

  it("shows only the newest rows up to the limit, with Show all and the real total", () => {
    render(<EventTimeline events={numbered(8)} collapsedRows={5} />);
    const timeline = screen.getByRole("region", { name: "Event timeline" });
    expect(within(timeline).getAllByRole("listitem")).toHaveLength(5);
    expect(within(timeline).getByText("thing 0")).toBeInTheDocument();
    expect(within(timeline).queryByText("thing 5")).toBeNull();
    expect(within(timeline).getByRole("button", { name: "Show all (8)" })).toBeInTheDocument();
  });

  it("shows every row after Show all, and goes back with Show fewer", () => {
    render(<EventTimeline events={numbered(8)} collapsedRows={5} />);
    fireEvent.click(screen.getByRole("button", { name: "Show all (8)" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
    fireEvent.click(screen.getByRole("button", { name: "Show fewer" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
  });

  it("has no Show all button when everything already fits", () => {
    render(<EventTimeline events={numbered(5)} collapsedRows={5} />);
    expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
  });

  it("without a limit shows all rows, as before", () => {
    render(<EventTimeline events={numbered(8)} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
    expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
  });
});
