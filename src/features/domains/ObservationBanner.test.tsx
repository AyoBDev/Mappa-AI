import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makeObservation } from "@/test/fixtures";
import { ObservationBanner } from "./ObservationBanner";

describe("ObservationBanner", () => {
  it("shows the title, the honest label chip and the real ids", () => {
    render(<ObservationBanner observation={makeObservation({ id: "D-007" })} score={0.43} inferenceId="inf-12345678-abcd" />);
    expect(screen.getByRole("heading", { name: "Same evidence, four lenses" })).toBeInTheDocument();
    expect(screen.getByText("possible pothole · 0.43")).toBeInTheDocument();
    expect(screen.getByText("D-007 · inference inf-1234")).toBeInTheDocument();
    expect(screen.getByText("Each lens reads the same stored observation. Nothing here changes it.")).toBeInTheDocument();
  });

  it("omits the inference id and the score when there are none", () => {
    render(<ObservationBanner observation={makeObservation({ id: "D-007" })} score={null} inferenceId={null} />);
    expect(screen.getByText("D-007")).toBeInTheDocument();
    expect(screen.getByText("possible pothole")).toBeInTheDocument();
  });

  it("never shows the raw API path or a class key", () => {
    const { container } = render(<ObservationBanner observation={makeObservation()} score={0.5} inferenceId={null} />);
    expect(container.textContent).not.toMatch(/\/api\//);
    expect(container.textContent).not.toMatch(/road_surface_damage_candidate/);
  });

  it.each([
    ["needs_review", "Needs review"],
    ["confirmed", "Confirmed"],
    ["dismissed", "Rejected"],
    ["more_info_requested", "Needs follow-up"],
  ] as const)("shows %s as %s", (reviewState, text) => {
    render(<ObservationBanner observation={makeObservation({ reviewState })} score={null} inferenceId={null} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("shows the synthetic and manual-location tags only where they apply", () => {
    const { rerender } = render(
      <ObservationBanner observation={makeObservation({ isSynthetic: false, locationSource: "gps" })} score={null} inferenceId={null} />,
    );
    expect(screen.queryByText("DEMO / SYNTHETIC")).toBeNull();
    expect(screen.queryByText("MANUAL LOCATION")).toBeNull();
    rerender(<ObservationBanner observation={makeObservation({ isSynthetic: true, locationSource: "manual" })} score={null} inferenceId={null} />);
    expect(screen.getByText("DEMO / SYNTHETIC")).toBeInTheDocument();
    expect(screen.getByText("MANUAL LOCATION")).toBeInTheDocument();
  });
});
