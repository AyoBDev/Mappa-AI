import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EvidenceImage } from "./EvidenceImage";

const BOX = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 };

describe("EvidenceImage", () => {
  it("shows the evidence frame with alt text", () => {
    render(<EvidenceImage src="/api/evidence/E-1" alt="Evidence for D-001" />);
    expect(screen.getByRole("img", { name: "Evidence for D-001" })).toHaveAttribute("src", "/api/evidence/E-1");
  });

  it("draws the model's box at its normalised position with a label chip and model score", () => {
    render(<EvidenceImage src="/e" alt="x" detection={{ bbox: BOX, label: "possible pothole", score: 0.4213 }} />);
    const box = screen.getByTestId("detection-box");
    expect(box).toHaveStyle({ left: "10%", top: "20%", width: "30%", height: "40%" });
    expect(screen.getByText("possible pothole · 0.42")).toBeInTheDocument();
    expect(box).toHaveAccessibleName("Model box: possible pothole, model score 0.42");
  });

  it("draws no box when the observation has no stored detection", () => {
    render(<EvidenceImage src="/e" alt="x" detection={null} />);
    expect(screen.queryByTestId("detection-box")).toBeNull();
  });

  it("shows a plain message instead of a broken image when the frame fails to load", () => {
    render(<EvidenceImage src="/e" alt="x" detection={{ bbox: BOX, label: "a", score: 0.5 }} />);
    fireEvent.error(screen.getByRole("img", { name: "x" }));
    expect(screen.getByText("Evidence image unavailable")).toBeInTheDocument();
    expect(screen.queryByTestId("detection-box")).toBeNull();
  });

  it("shows a placeholder message when there is no evidence url", () => {
    render(<EvidenceImage src={null} alt="x" />);
    expect(screen.getByText("No evidence image")).toBeInTheDocument();
  });
});
