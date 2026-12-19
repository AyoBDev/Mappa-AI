import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makeDomainView } from "@/test/fixtures";
import { LensCard, MAX_VISIBLE_ACTIONS } from "./LensCard";

const VIEW = makeDomainView({
  domain: "insurance",
  workflowItem: "Property evidence item",
  relevance: "Insurance relevance text.",
  workflowActions: ["Action one", "Action two", "Action three", "Action four", "Action five"],
  requiredInputs: ["Site photo"],
  canConclude: ["A visual candidate was recorded"],
  cannotConclude: ["Premium", "Underwriting decision"],
  packVersion: "1.1.0",
});

function card(overrides: Partial<Parameters<typeof LensCard>[0]> = {}) {
  return (
    <LensCard domain="insurance" state={{ status: "ready", view: VIEW }} active={false} dimmed={false} onSelect={() => {}} {...overrides} />
  );
}

describe("LensCard", () => {
  it("fills the card only from the domain view", () => {
    render(card());
    expect(screen.getByText("Property evidence item")).toBeInTheDocument();
    expect(screen.getByText("Insurance relevance text.")).toBeInTheDocument();
    expect(screen.getByText("Pack 1.1.0")).toBeInTheDocument();
  });

  it("shows at most three next steps and counts the rest", () => {
    render(card());
    expect(MAX_VISIBLE_ACTIONS).toBe(3);
    expect(screen.getByText("Action three")).toBeInTheDocument();
    expect(screen.queryByText("Action four")).toBeNull();
    expect(screen.getByText("+2 more")).toBeInTheDocument();
  });

  it("never shows what the pack says it cannot conclude (removed on purpose, founder request 19 Dec 2026)", () => {
    render(card());
    fireEvent.click(screen.getByRole("button", { name: "Show details" }));
    expect(screen.queryByText(/Can't conclude|Cannot conclude/)).toBeNull();
    expect(screen.queryByText("Premium")).toBeNull();
    expect(screen.queryByText("Underwriting decision")).toBeNull();
  });

  it("keeps required inputs and what it can conclude behind a Show details disclosure", () => {
    render(card());
    expect(screen.queryByText("Site photo")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show details" }));
    expect(screen.getByText("Site photo")).toBeInTheDocument();
    expect(screen.getByText("A visual candidate was recorded")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hide details" }));
    expect(screen.queryByText("Site photo")).toBeNull();
  });

  it("marks the active card and selects a card when it is clicked", () => {
    const onSelect = vi.fn();
    const { rerender } = render(card({ onSelect }));
    const select = screen.getByRole("button", { name: "Show Insurance lens" });
    expect(select).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(select);
    expect(onSelect).toHaveBeenCalledWith("insurance");
    rerender(card({ onSelect, active: true }));
    expect(screen.getByRole("button", { name: "Show Insurance lens" })).toHaveAttribute("aria-pressed", "true");
  });

  it("uses the same pill style for Emergency as for the others, with no red", () => {
    const { container } = render(
      <LensCard domain="emergency" state={{ status: "ready", view: makeDomainView({ domain: "emergency" }) }} active={false} dimmed={false} onSelect={() => {}} />,
    );
    expect(container.innerHTML).not.toMatch(/error|red/);
  });

  it("dims the card when the observation was rejected", () => {
    render(card({ dimmed: true }));
    expect(screen.getByTestId("lens-card-insurance")).toHaveAttribute("data-dimmed", "true");
  });

  it("shows loading and the server's reason when the view fails", () => {
    const { rerender } = render(card({ state: { status: "loading" } }));
    expect(screen.getByText("Loading lens…")).toBeInTheDocument();
    rerender(card({ state: { status: "error", message: "Domain pack missing" } }));
    expect(screen.getByRole("alert")).toHaveTextContent("Domain pack missing");
  });
});
