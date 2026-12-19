import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { DomainName } from "@/lib/schemas";
import { renderCommand } from "@/test/commandHarness";
import { makeDetail, makeDomainView, makeObservation } from "@/test/fixtures";
import { REAL_PACKS, REAL_ROAD_USERS } from "@/test/realPacks";
import { makeFakeDataSource } from "@/test/render";

const DOMAINS = ["government", "insurance", "telecom", "emergency"] as const;
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PACKS_ROUTE = "/command/lenses/packs";
const MODEL_ID = "IDEA-Research/grounding-dino-tiny";
const INTENTS = [
  { intent: "session_summary", example: "What has been observed in this session?" },
  { intent: "needs_review", example: "Which observations need review?" },
  { intent: "by_category", example: "What do we have by category (road, drainage, water, asset)?" },
  { intent: "insurer_needs", example: "What would an insurer need?" },
  { intent: "signal_quality", example: "Is the signal good here?" },
];

function setup(route = PACKS_ROUTE, overrides: Parameters<typeof makeFakeDataSource>[0] = {}) {
  const source = makeFakeDataSource({
    listDomainPacks: async () => DOMAINS.map((id) => ({ id, name: REAL_PACKS[id].name, version: REAL_PACKS[id].version, promptCount: REAL_PACKS[id].prompts.length })),
    getDomainPack: async (id) => REAL_PACKS[id as DomainName],
    getVisionRules: async () => ({ modelId: MODEL_ID, boxThreshold: 0.3, textThreshold: 0.25, roadUsers: REAL_ROAD_USERS }),
    listAskIntents: async () => INTENTS,
    listObservations: async () => [makeObservation()],
    getObservation: async () => makeDetail(),
    getDomainView: async (id, domain) => makeDomainView({ observationId: id, domain }),
    ask: async () => ({ answer: "Two observations need review.", intent: "needs_review", observationIds: ["D-001"], inferenceIds: [], limitations: ["Rule-based answer."] }),
    ...overrides,
  });
  return renderCommand({}, source, route);
}

function packCard(domain: DomainName) {
  return screen.getByTestId(`pack-card-${domain}`);
}

describe("Domain Packs & Class Rules: pack cards", () => {
  it("shows four pack cards with the real version and prompt count from the pack files", async () => {
    setup();
    for (const domain of DOMAINS) {
      const pack = REAL_PACKS[domain];
      const card = await screen.findByTestId(`pack-card-${domain}`);
      expect(within(card).getByText(`v${pack.version} · ${pack.prompts.length} prompts`)).toBeInTheDocument();
    }
  });

  it("marks the active pack, and the others available", async () => {
    setup();
    await screen.findByTestId("pack-card-government");
    expect(within(packCard("government")).getByText("Active pack")).toBeInTheDocument();
    expect(packCard("government")).toHaveAttribute("aria-pressed", "true");
    for (const domain of ["insurance", "telecom", "emergency"] as const) {
      expect(within(packCard(domain)).getByText("Available")).toBeInTheDocument();
      expect(packCard(domain)).toHaveAttribute("aria-pressed", "false");
    }
  });

  it("makes the clicked pack the active domain everywhere", async () => {
    setup();
    await screen.findByTestId("pack-card-telecom");
    fireEvent.click(packCard("telecom"));
    expect(packCard("telecom")).toHaveAttribute("aria-pressed", "true");
    expect(packCard("government")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("link", { name: "Live Capture" }).getAttribute("href")).toContain("domain=telecom");
  });

  it("starts on the pack named in ?domain=", async () => {
    setup(`${PACKS_ROUTE}?domain=emergency`);
    await screen.findByTestId("pack-card-emergency");
    expect(packCard("emergency")).toHaveAttribute("aria-pressed", "true");
  });
});

describe("Domain Packs & Class Rules: class rules table", () => {
  it("lists every prompt of the active pack: phrase, label, matching words and class key", async () => {
    setup();
    const table = await screen.findByRole("table", { name: /what the model looks for/i });
    const rows = within(table).getAllByRole("row").slice(1);
    const pack = REAL_PACKS.government;
    expect(rows).toHaveLength(pack.prompts.length);
    pack.prompts.forEach((prompt, index) => {
      const cells = within(rows[index]).getAllByRole("cell");
      expect(cells.map((cell) => cell.textContent)).toEqual([prompt.phrase, prompt.label, prompt.matchTerms.join(", "), prompt.classKey]);
    });
  });

  it("headed with the pack name and its version, and follows the active pack", async () => {
    setup();
    await screen.findByRole("table", { name: /what the model looks for/i });
    fireEvent.click(packCard("telecom"));
    const heading = await screen.findByRole("heading", { name: `${REAL_PACKS.telecom.name}: what the model looks for` });
    expect(heading).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("class-rules-version")).toHaveTextContent(`v${REAL_PACKS.telecom.version}`));
    const table = screen.getByRole("table", { name: /what the model looks for/i });
    expect(within(table).getByText(REAL_PACKS.telecom.prompts[0].classKey)).toBeInTheDocument();
  });

  it("shows the road users every pack shares in a second table", async () => {
    setup();
    const table = await screen.findByRole("table", { name: /road users/i });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(REAL_ROAD_USERS.length);
    expect(REAL_ROAD_USERS.length).toBeGreaterThan(0);
    REAL_ROAD_USERS.forEach((prompt, index) => {
      const cells = within(rows[index]).getAllByRole("cell");
      expect(cells.map((cell) => cell.textContent)).toEqual([prompt.phrase, prompt.label, prompt.matchTerms.join(", "), prompt.classKey]);
    });
  });

  it("writes the thresholds and model from the server's rules, not from the page", async () => {
    setup(PACKS_ROUTE, { getVisionRules: async () => ({ modelId: "someone/other-model", boxThreshold: 0.5, textThreshold: 0.4, roadUsers: [] }) });
    expect(await screen.findByText("Thresholds for every class: box ≥ 0.50 · text ≥ 0.40 · model other-model")).toBeInTheDocument();
  });

  it("drops the owner prefix of the model id, as the header chip does", async () => {
    setup();
    expect(await screen.findByText("Thresholds for every class: box ≥ 0.30 · text ≥ 0.25 · model grounding-dino-tiny")).toBeInTheDocument();
  });

  it("explains how unmatched and mixed model output is shown", async () => {
    setup();
    expect(await screen.findByText(/matches no prompt is shown as "<words> \(unclassified\)"/)).toBeInTheDocument();
    expect(screen.getByText(/never upgraded to a class/)).toBeInTheDocument();
  });

  it("says why the pack could not load, and why the rules could not", async () => {
    setup(PACKS_ROUTE, {
      getDomainPack: async () => {
        throw new Error("pack service down");
      },
      getVisionRules: async () => {
        throw new Error("rules service down");
      },
    });
    expect(await screen.findByText("The pack could not be loaded: pack service down.")).toBeInTheDocument();
    expect(await screen.findByText("The model rules could not be loaded: rules service down.")).toBeInTheDocument();
  });
});

describe("Domain Packs & Class Rules: Ask Mappa AI rules", () => {
  it("says how answers are made and that they cite and list limits", async () => {
    setup();
    expect(await screen.findByText(/Answers are built by rules from this session's stored records\. No language model\./)).toBeInTheDocument();
    expect(screen.getByText(/Every answer cites the observation ids it used and lists its limits\./)).toBeInTheDocument();
  });

  it("lists the real intents, each with its example question and the intent name", async () => {
    setup();
    for (const { intent, example } of INTENTS) {
      const chip = await screen.findByRole("button", { name: new RegExp(escapeRegExp(example)) });
      expect(within(chip).getByText(intent)).toBeInTheDocument();
    }
    expect(screen.queryByText("unknown")).not.toBeInTheDocument();
    expect(screen.queryByText("dispatch_triage")).not.toBeInTheDocument();
  });

  it("clicking an intent goes to the lenses page and asks that question in the Ask card", async () => {
    const { source } = setup();
    fireEvent.click(await screen.findByRole("button", { name: /Which observations need review\?/ }));
    expect(await screen.findByText("Two observations need review.")).toBeInTheDocument();
    expect(source.ask).toHaveBeenCalledTimes(1);
    expect(source.ask).toHaveBeenCalledWith({ domainPackId: "government", question: "Which observations need review?", selectedObservationId: "D-001" });
    expect(screen.getByRole("link", { name: "D-001" })).toBeInTheDocument();
    expect(screen.queryByTestId("pack-card-government")).not.toBeInTheDocument();
  });

  it("asks with the pack that was active on the packs page", async () => {
    const { source } = setup();
    await screen.findByTestId("pack-card-insurance");
    fireEvent.click(packCard("insurance"));
    fireEvent.click(await screen.findByRole("button", { name: /What would an insurer need\?/ }));
    await screen.findByText("Two observations need review.");
    expect(source.ask).toHaveBeenCalledWith(expect.objectContaining({ domainPackId: "insurance", question: "What would an insurer need?" }));
  });

  it("names what the active pack never concludes, and what a person must supply", async () => {
    setup();
    const never = await screen.findByRole("heading", { name: "This pack never concludes" });
    const section = never.closest("section") as HTMLElement;
    for (const item of REAL_PACKS.government.cannotConclude) expect(within(section).getByText(item)).toBeInTheDocument();
    const supply = screen.getByRole("heading", { name: "A person must supply" });
    for (const item of REAL_PACKS.government.requiredInputs) expect(within(supply.closest("section") as HTMLElement).getByText(item)).toBeInTheDocument();
  });

  it("follows the active pack for the never-concludes list", async () => {
    setup();
    await screen.findByTestId("pack-card-telecom");
    fireEvent.click(packCard("telecom"));
    await waitFor(() => expect(screen.getByText(REAL_PACKS.telecom.cannotConclude[0])).toBeInTheDocument());
  });
});

describe("Domain Packs & Class Rules: navigation", () => {
  it("keeps Domain Lenses & Ask AI as the current workspace", async () => {
    setup();
    await screen.findByTestId("pack-card-government");
    const nav = screen.getByRole("navigation", { name: "Workspaces" });
    const current = within(nav).getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual(["Domain Lenses & Ask AI"]);
  });

  it("goes back to the lenses page through the router, keeping the domain", async () => {
    setup(`${PACKS_ROUTE}?domain=telecom`);
    fireEvent.click(await screen.findByRole("link", { name: "Back to Domain Lenses" }));
    expect(await screen.findByText("Same evidence, four lenses")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show Telecom lens" })).toHaveAttribute("aria-pressed", "true");
  });

  it("is reached from a Pack rules button on the lenses page", async () => {
    setup("/command/lenses?obs=D-001");
    fireEvent.click(await screen.findByRole("link", { name: "Pack rules" }));
    expect(await screen.findByTestId("pack-card-government")).toBeInTheDocument();
  });
});

describe("Domain Packs & Class Rules: honesty", () => {
  const FORBIDDEN = ["Severity", "Priority", "Urgent", "SLA", "Min Conf", "dispatch_triage", "sla_summary", "corridor_cluster", "/api/", "Cannot conclude", "cannot conclude"];

  it.each(DOMAINS)("never shows a forbidden word on the %s pack, outside the pack's own never-concludes list", async (domain) => {
    setup(`${PACKS_ROUTE}?domain=${domain}`);
    await screen.findByRole("table", { name: /what the model looks for/i });
    await screen.findByText(/Thresholds for every class/);
    expect(screen.getByTestId("pack-never-concludes")).toBeInTheDocument();
    const page = document.body.cloneNode(true) as HTMLElement;
    page.querySelector('[data-testid="pack-never-concludes"]')?.remove();
    const text = page.textContent ?? "";
    for (const word of FORBIDDEN) expect(text, word).not.toContain(word);
  });

  it("shows none of the design's sample values", async () => {
    setup();
    await screen.findByRole("table", { name: /what the model looks for/i });
    const text = document.body.textContent ?? "";
    for (const sample of ["pack_gov_v2", "road_pothole", "PW-RD-04", "Hydro-jetting", "12 classes"]) expect(text, sample).not.toContain(sample);
  });

  it("uses no red or warning colours for the Emergency card", async () => {
    setup();
    const card = await screen.findByTestId("pack-card-emergency");
    expect(card.innerHTML).not.toMatch(/text-error|bg-error|text-warning/);
  });
});
