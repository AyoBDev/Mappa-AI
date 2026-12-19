import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderCommand } from "@/test/commandHarness";
import { makeDetail, makeDomainView, makeObservation } from "@/test/fixtures";
import { makeFakeDataSource } from "@/test/render";

const DOMAINS = ["government", "insurance", "telecom", "emergency"] as const;

function setup(route: string, overrides: Parameters<typeof makeFakeDataSource>[0] = {}, observations = [makeObservation()]) {
  const source = makeFakeDataSource({
    listObservations: async () => observations,
    getObservation: async (id) =>
      makeDetail({
        ...(observations.find((observation) => observation.id === id) ?? observations[0]),
        inference: { inferenceId: "inf-12345678-abcd" },
        detection: { label: "possible pothole", score: 0.43, bbox: { x: 0.1, y: 0.1, width: 0.2, height: 0.2 } },
      }),
    getDomainView: async (id, domain) => makeDomainView({ observationId: id, domain, workflowItem: `${domain} work item`, relevance: `${domain} relevance` }),
    ...overrides,
  });
  return renderCommand({}, source, route);
}

describe("Domain Lenses & Ask AI", () => {
  it("fetches all four domain views for the one observation and shows four lens cards", async () => {
    const { source } = setup("/command/lenses?obs=D-001");
    for (const domain of DOMAINS) {
      expect(await screen.findByText(`${domain} work item`)).toBeInTheDocument();
      expect(source.getDomainView).toHaveBeenCalledWith("D-001", domain);
    }
  });

  it("shows the banner with the real label, score and inference id", async () => {
    setup("/command/lenses?obs=D-001");
    expect(await screen.findByText("possible pothole · 0.43")).toBeInTheDocument();
    expect(screen.getByText("D-001 · inference inf-1234")).toBeInTheDocument();
  });

  it("uses the most recent observation when there is no ?obs=", async () => {
    const older = makeObservation({ id: "D-001", observedAt: "2026-12-18T09:00:00Z" });
    const newer = makeObservation({ id: "D-002", observedAt: "2026-12-18T11:00:00Z" });
    const { source } = setup("/command/lenses", {}, [older, newer]);
    await waitFor(() => expect(source.getDomainView).toHaveBeenCalledWith("D-002", "government"));
    expect(source.getDomainView).not.toHaveBeenCalledWith("D-001", "government");
  });

  it("switches observation with the picker", async () => {
    const first = makeObservation({ id: "D-001", observedAt: "2026-12-18T09:00:00Z" });
    const second = makeObservation({ id: "D-002", observedAt: "2026-12-18T11:00:00Z" });
    const { source } = setup("/command/lenses", {}, [first, second]);
    const picker = await screen.findByLabelText("Observation");
    fireEvent.change(picker, { target: { value: "D-001" } });
    await waitFor(() => expect(source.getDomainView).toHaveBeenCalledWith("D-001", "telecom"));
  });

  it("makes the clicked lens the active domain, with the active card pressed", async () => {
    setup("/command/lenses?obs=D-001");
    await screen.findByText("telecom work item");
    expect(screen.getByRole("button", { name: "Show Government lens" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Show Telecom lens" }));
    expect(screen.getByRole("button", { name: "Show Telecom lens" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Show Government lens" })).toHaveAttribute("aria-pressed", "false");
  });

  it("dims every lens and says so when the observation was rejected", async () => {
    setup("/command/lenses?obs=D-001", {}, [makeObservation({ reviewState: "dismissed" })]);
    expect(await screen.findByText("Rejected by reviewer: lenses shown for the record only.")).toBeInTheDocument();
    for (const domain of DOMAINS) {
      expect(screen.getByTestId(`lens-card-${domain}`)).toHaveAttribute("data-dimmed", "true");
    }
  });

  it("shows an empty state linking to Live Capture when nothing is saved", async () => {
    setup("/command/lenses", {}, []);
    expect(await screen.findByText(/No observations yet/)).toBeInTheDocument();
    const main = screen.getByRole("main");
    expect(within(main).getByRole("link", { name: "Live Capture" })).toHaveAttribute("href", "/command");
  });

  it("shows none of the design's invented sample values", async () => {
    const { container } = setup("/command/lenses?obs=D-001");
    await screen.findByText("telecom work item");
    expect(container.textContent).not.toMatch(/Priority P1|SLA|Risk Index|Metro Ring|Alert: Active|cone perimeter|\/api\//);
  });

  it("asks with the selected observation and the active domain, and links citations to the map", async () => {
    const { source } = setup("/command/lenses?obs=D-001", {
      ask: async () => ({ answer: "One observation.", intent: "list_observations", observationIds: ["D-001"], inferenceIds: ["inf-9"], limitations: ["Stored records only."] }),
    });
    await screen.findByText("telecom work item");
    fireEvent.click(screen.getByRole("button", { name: "Show Insurance lens" }));
    const ask = screen.getByRole("complementary", { name: "Ask Mappa AI" });
    fireEvent.click(within(ask).getByRole("button", { name: "Which observations need review?" }));
    await waitFor(() =>
      expect(source.ask).toHaveBeenCalledWith({ domainPackId: "insurance", question: "Which observations need review?", selectedObservationId: "D-001" }),
    );
    expect(await within(ask).findByText("Intent: list_observations")).toBeInTheDocument();
    expect(within(ask).getByText("Pack: Insurance")).toBeInTheDocument();
    expect(within(ask).getByRole("link", { name: "D-001" })).toHaveAttribute("href", "/command/map?obs=D-001");
    expect(within(ask).getByText("inf-9")).toBeInTheDocument();
    expect(within(ask).getByText("Stored records only.")).toBeInTheDocument();
  });
});
