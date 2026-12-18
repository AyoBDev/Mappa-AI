import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makeObservation } from "@/test/fixtures";
import { ObservationList } from "./ObservationList";

const synthetic = makeObservation({ id: "D-001", label: "possible pothole", observedAt: "2026-12-18T10:00:00Z" });
const real = makeObservation({
  id: "O-REAL",
  isSynthetic: false,
  sourceType: "live_phone",
  label: "streetlight candidate",
  locationSource: "gps",
  observedAt: "2026-12-18T12:00:00Z",
});

describe("ObservationList", () => {
  it("tags synthetic items DEMO / SYNTHETIC and leaves real items untagged", () => {
    render(<ObservationList observations={[synthetic, real]} onSelect={() => {}} />);
    const items = screen.getAllByRole("listitem");
    expect(within(items.find((item) => item.textContent?.includes("possible pothole"))!).getByText("DEMO / SYNTHETIC")).toBeInTheDocument();
    expect(within(items.find((item) => item.textContent?.includes("streetlight candidate"))!).queryByText("DEMO / SYNTHETIC")).toBeNull();
  });

  it("shows newest first even when given oldest first", () => {
    render(<ObservationList observations={[synthetic, real]} onSelect={() => {}} />);
    const labels = screen.getAllByRole("listitem").map((item) => item.textContent ?? "");
    expect(labels[0]).toContain("streetlight candidate");
    expect(labels[1]).toContain("possible pothole");
  });

  it("shows the review state in words", () => {
    render(<ObservationList observations={[makeObservation({ reviewState: "needs_review" })]} onSelect={() => {}} />);
    expect(screen.getByText("Needs review")).toBeInTheDocument();
  });

  it("marks a manual location", () => {
    render(<ObservationList observations={[synthetic]} onSelect={() => {}} />);
    expect(screen.getByText("MANUAL LOCATION")).toBeInTheDocument();
  });

  it("calls onSelect with the observation id when an item is clicked", () => {
    const onSelect = vi.fn();
    render(<ObservationList observations={[synthetic]} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: /possible pothole/ }));
    expect(onSelect).toHaveBeenCalledWith("D-001");
  });

  it("marks the selected item", () => {
    render(<ObservationList observations={[synthetic, real]} selectedId="D-001" onSelect={() => {}} />);
    expect(screen.getByRole("button", { name: /possible pothole/ })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: /streetlight candidate/ })).not.toHaveAttribute("aria-current");
  });

  it("explains an empty list without implying anything is safe", () => {
    render(<ObservationList observations={[]} onSelect={() => {}} />);
    expect(screen.getByText("No observations saved yet.")).toBeInTheDocument();
    expect(screen.queryByText(/safe/i)).toBeNull();
  });

  it("shows an unclassified detection label as it is", () => {
    render(<ObservationList observations={[makeObservation({ classKey: "unmapped", label: "road (unclassified)" })]} onSelect={() => {}} />);
    expect(screen.getByText("road (unclassified)")).toBeInTheDocument();
  });
});
