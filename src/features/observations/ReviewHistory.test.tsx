import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makeReviewAction } from "@/test/fixtures";
import { ReviewHistory } from "./ReviewHistory";

describe("ReviewHistory", () => {
  it("renders rows in the order given with previous → new state", () => {
    render(
      <ReviewHistory
        actions={[
          makeReviewAction({ id: "R1", action: "request_more_info", previousState: "needs_review", newState: "more_info_requested", createdAt: "2026-12-18T10:05:00Z" }),
          makeReviewAction({ id: "R2", action: "confirm", previousState: "more_info_requested", newState: "confirmed", createdAt: "2026-12-18T10:10:00Z" }),
        ]}
      />,
    );
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("Needs review → More info requested");
    expect(rows[1]).toHaveTextContent("More info requested → Confirmed");
  });

  it("shows the action, reviewer and note", () => {
    render(<ReviewHistory actions={[makeReviewAction({ action: "dismiss", note: "Duplicate of D-002", reviewer: "demo-reviewer", newState: "dismissed" })]} />);
    const row = screen.getByRole("listitem");
    expect(within(row).getByText("Dismissed")).toBeInTheDocument();
    expect(row).toHaveTextContent("demo-reviewer");
    expect(row).toHaveTextContent("Duplicate of D-002");
  });

  it("shows a class change for a correction", () => {
    render(
      <ReviewHistory
        actions={[makeReviewAction({ action: "correct", newState: "corrected", previousClassKey: "road_surface_damage_candidate", newClassKey: "streetlight_candidate" })]}
      />,
    );
    expect(screen.getByRole("listitem")).toHaveTextContent("road_surface_damage_candidate → streetlight_candidate");
  });

  it("says plainly when nothing has been reviewed yet", () => {
    render(<ReviewHistory actions={[]} />);
    expect(screen.getByText("No review actions yet.")).toBeInTheDocument();
    expect(screen.queryByRole("listitem")).toBeNull();
  });
});
