import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WHOLE_FRAME } from "@/features/live/captureTarget";
import { makeDetection } from "@/test/fakeVision";
import { DetectionStrip } from "./DetectionStrip";

const DETECTIONS = [
  makeDetection({ detectionId: "a", label: "possible pothole", classKey: "pothole_key", score: 0.43 }),
  makeDetection({ detectionId: "b", label: "person", classKey: "person_key", score: 0.78 }),
  makeDetection({ detectionId: "c", label: "road (unclassified)", classKey: "road_key", score: 0.44 }),
];

function setup(selectedId = WHOLE_FRAME, detections = DETECTIONS) {
  const onSelect = vi.fn();
  render(<DetectionStrip detections={detections} selectedId={selectedId} onSelect={onSelect} />);
  const items = screen.getAllByRole("button");
  return { onSelect, items };
}

describe("DetectionStrip", () => {
  it("lists Whole frame first, then the detections sorted by model score", () => {
    const { items } = setup();
    expect(items.map((item) => item.textContent)).toEqual([
      "Whole frameThe full analysed frameSelected for evidence",
      "person_keyDET-1 · personscore 0.78",
      "road_keyDET-2 · road (unclassified)score 0.44",
      "pothole_keyDET-3 · possible potholescore 0.43",
    ]);
  });

  it("marks Whole frame as the one selected for evidence by default", () => {
    const { items } = setup();
    expect(items[0]).toHaveTextContent("Selected for evidence");
    expect(items[0]).toHaveAttribute("aria-pressed", "true");
    expect(items[1]).not.toHaveTextContent("Selected for evidence");
  });

  it("marks a chosen detection, and only that one", () => {
    const { items } = setup("a");
    const [whole, person, , pothole] = items;
    expect(pothole).toHaveTextContent("Selected for evidence");
    expect(pothole).toHaveAttribute("aria-pressed", "true");
    expect(person).toHaveAttribute("aria-pressed", "false");
    expect(whole).toHaveAttribute("aria-pressed", "false");
  });

  it("selects a detection when its item is clicked, and the whole frame from its own item", () => {
    const { onSelect, items } = setup();
    fireEvent.click(items[3]);
    expect(onSelect).toHaveBeenLastCalledWith("a");
    fireEvent.click(items[0]);
    expect(onSelect).toHaveBeenLastCalledWith(WHOLE_FRAME);
  });

  it("shows six detections and then how many more there are", () => {
    const many = Array.from({ length: 9 }, (_, index) => makeDetection({ detectionId: `d${index}`, label: `thing ${index}`, score: 0.3 + index / 100 }));
    const { items } = setup(WHOLE_FRAME, many);
    expect(items).toHaveLength(7); // Whole frame + 6
    expect(screen.getByText("+3 more")).toBeInTheDocument();
  });

  it("with no detections shows only the Whole frame item", () => {
    const { items } = setup(WHOLE_FRAME, []);
    expect(items).toHaveLength(1);
    expect(screen.queryByText(/more$/)).toBeNull();
  });

  it("invents no description for a detection", () => {
    setup();
    const list = screen.getByRole("list", { name: "Detections on the analysed frame" });
    expect(within(list).queryByText(/overhead|curbside|runoff/i)).toBeNull();
  });
});
