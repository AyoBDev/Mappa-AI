import { fireEvent, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import type { DataSource } from "@/lib/dataSource";
import { DataSourceProvider } from "@/lib/DataSourceProvider";
import { makeFakeDataSource, renderWithSource } from "@/test/render";
import { AskMappaCard, SUGGESTED_QUESTIONS } from "./AskMappaCard";

const ANSWER = {
  answer: "2 observations are waiting for review.",
  intent: "needs_review",
  observationIds: ["D-001", "D-002"],
  inferenceIds: [],
  limitations: ["Counts only stored records."],
};

function setup(onOpenObservation = vi.fn(), domain: "government" | "insurance" = "government") {
  const source = makeFakeDataSource({ ask: async () => ANSWER });
  renderWithSource(<AskMappaCard domain={domain} onOpenObservation={onOpenObservation} />, source);
  return { source, onOpenObservation };
}

describe("AskMappaCard", () => {
  it("is titled Mappa AI and says the answers are built by rules, not a language model", () => {
    setup();
    expect(screen.getByRole("heading", { name: "Ask Mappa AI" })).toBeInTheDocument();
    expect(screen.getByText("Answers are built by rules from this session's stored records. No language model.")).toBeInTheDocument();
    expect(screen.queryByText(/POST \/api\/ask/)).toBeNull();
  });

  it("shows five suggestion chips matching the questions the server understands", () => {
    setup();
    expect(SUGGESTED_QUESTIONS).toHaveLength(5);
    for (const question of SUGGESTED_QUESTIONS) {
      expect(screen.getByRole("button", { name: question })).toBeInTheDocument();
    }
  });

  it("clicking a chip sends exactly that question with the active domain", async () => {
    const { source } = setup(undefined, "insurance");
    fireEvent.click(screen.getByRole("button", { name: "Which observations need review?" }));
    await waitFor(() => expect(source.ask).toHaveBeenCalledTimes(1));
    expect(source.ask).toHaveBeenCalledWith({ domainPackId: "insurance", question: "Which observations need review?" });
  });

  it("shows the answer, cited IDs as links and limitations", async () => {
    const { onOpenObservation } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Which observations need review?" }));
    expect(await screen.findByText("2 observations are waiting for review.")).toBeInTheDocument();
    expect(screen.getByText("Counts only stored records.")).toBeInTheDocument();
    expect(screen.getByText("Limitations")).toBeInTheDocument();
    expect(screen.getByText("Intent: needs_review")).toBeInTheDocument();
    expect(screen.getByText("Pack: Government")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "D-002" });
    expect(link).toBeInTheDocument();
    fireEvent.click(link);
    expect(onOpenObservation).toHaveBeenCalledWith("D-002");
  });

  it("shows inference ids as plain text, not links", async () => {
    const source = makeFakeDataSource({ ask: async () => ({ ...ANSWER, inferenceIds: ["inf-9"] }) });
    renderWithSource(<AskMappaCard domain="government" onOpenObservation={() => {}} />, source);
    fireEvent.click(screen.getByRole("button", { name: SUGGESTED_QUESTIONS[0] }));
    expect(await screen.findByText("inf-9")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "inf-9" })).toBeNull();
  });

  it("sends a typed question and clears the box", async () => {
    const { source } = setup();
    const box = screen.getByLabelText("Ask about this observation or session");
    fireEvent.change(box, { target: { value: "  What is here? " } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await waitFor(() => expect(source.ask).toHaveBeenCalled());
    expect(source.ask).toHaveBeenCalledWith({ domainPackId: "government", question: "What is here?" });
    await waitFor(() => expect(box).toHaveValue(""));
  });

  it("does not send a blank question", () => {
    const { source } = setup();
    expect(screen.getByRole("button", { name: "Ask" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Ask about this observation or session"), { target: { value: "   " } });
    expect(screen.getByRole("button", { name: "Ask" })).toBeDisabled();
    expect(source.ask).not.toHaveBeenCalled();
  });

  it("shows an error when the question fails", async () => {
    const source = makeFakeDataSource({
      ask: async () => {
        throw new Error("Server unreachable");
      },
    });
    renderWithSource(<AskMappaCard domain="government" onOpenObservation={() => {}} />, source);
    fireEvent.click(screen.getByRole("button", { name: SUGGESTED_QUESTIONS[0] }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Ask Mappa could not answer: Server unreachable");
  });
  it("asks a question sent from another screen once, and tells the sender", async () => {
    const source = makeFakeDataSource({ ask: async () => ANSWER });
    const onInitialQuestionAsked = vi.fn();
    const card = (
      <AskMappaCard domain="telecom" selectedObservationId="D-001" onOpenObservation={() => {}} initialQuestion="Is the signal good here?" onInitialQuestionAsked={onInitialQuestionAsked} />
    );
    const { rerender } = renderWithSource(card, source);
    expect(await screen.findByText(ANSWER.answer)).toBeInTheDocument();
    expect(source.ask).toHaveBeenCalledWith({ domainPackId: "telecom", question: "Is the signal good here?", selectedObservationId: "D-001" });
    expect(onInitialQuestionAsked).toHaveBeenCalledTimes(1);
    rerender(
      <MemoryRouter>
        <DataSourceProvider source={source as unknown as DataSource}>{card}</DataSourceProvider>
      </MemoryRouter>,
    );
    expect(source.ask).toHaveBeenCalledTimes(1);
  });

  it("asks nothing on its own when no question was sent", () => {
    const { source } = setup();
    expect(source.ask).not.toHaveBeenCalled();
  });
});
