import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeMap } from "@/test/fakeMaplibre";
import { makeDetail, makeObservation } from "@/test/fixtures";
import { renderCommand } from "@/test/commandHarness";
import { makeFakeDataSource } from "@/test/render";

vi.mock("maplibre-gl", async () => (await import("@/test/fakeMaplibre")).fakeMaplibreModule());
vi.mock("pmtiles", () => ({ Protocol: class { tile = vi.fn(); } }));

const seeds = ["D-001", "D-002", "D-003"].map((id, index) =>
  makeObservation({ id, label: `synthetic item ${id}`, observedAt: `2026-12-18T10:0${index}:00Z` }),
);

function setup(route: string) {
  const source = makeFakeDataSource({
    listObservations: async () => seeds,
    getObservation: async (id) => makeDetail({ id, label: `synthetic item ${id}` }),
  });
  return renderCommand({}, source, route);
}

beforeEach(() => fakeMap.reset());
afterEach(() => vi.unstubAllGlobals());

describe("Map & Review: the drawer follows ?obs=", () => {
  it("opens that observation's drawer when the page is opened with ?obs=", async () => {
    const view = setup("/command/map?obs=D-002");
    const drawer = await screen.findByRole("complementary", { name: "Observation details" });
    await waitFor(() => expect(view.source.getObservation).toHaveBeenCalledWith("D-002"));
    expect(await within(drawer).findByText(/synthetic item D-002/)).toBeInTheDocument();
  });

  it("opens no drawer without ?obs=", async () => {
    setup("/command/map");
    await screen.findAllByRole("button", { name: /synthetic item D-001/ });
    expect(screen.queryByRole("complementary", { name: "Observation details" })).toBeNull();
  });

  it("opens the drawer when a list item is clicked, and closes it with Close", async () => {
    setup("/command/map");
    const [listItem] = await screen.findAllByRole("button", { name: /synthetic item D-003/ });
    fireEvent.click(listItem);
    expect(await screen.findByRole("complementary", { name: "Observation details" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("complementary", { name: "Observation details" })).toBeNull();
  });

  it("keeps the map and the list on the same page as the drawer", async () => {
    setup("/command/map?obs=D-001");
    await screen.findByRole("complementary", { name: "Observation details" });
    expect(fakeMap.maps).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: /synthetic item D-002/ }).length).toBeGreaterThan(0);
  });

  it("shows how many observations there are", async () => {
    setup("/command/map");
    expect(await screen.findByText("3 total")).toBeInTheDocument();
  });

  it("filters the list to the ones that need review, and back to all", async () => {
    const mixed = [
      makeObservation({ id: "D-001", label: "item one", reviewState: "needs_review", observedAt: "2026-12-18T10:00:00Z" }),
      makeObservation({ id: "D-002", label: "item two", reviewState: "confirmed", observedAt: "2026-12-18T10:01:00Z" }),
    ];
    const source = makeFakeDataSource({ listObservations: async () => mixed, getObservation: async (id) => makeDetail({ id }) });
    renderCommand({}, source, "/command/map");
    const list = within(await screen.findByRole("region", { name: "Observations" }));
    await list.findByRole("button", { name: /item two/ });
    fireEvent.click(screen.getByRole("button", { name: "Needs review" }));
    expect(list.queryByRole("button", { name: /item two/ })).toBeNull();
    expect(list.getByRole("button", { name: /item one/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(list.getByRole("button", { name: /item two/ })).toBeInTheDocument();
  });

  it("hides the demo records when the Synthetic box is unticked", async () => {
    const mixed = [
      makeObservation({ id: "D-001", label: "demo item", isSynthetic: true }),
      makeObservation({ id: "O-1", label: "live item", isSynthetic: false, observedAt: "2026-12-18T11:00:00Z" }),
    ];
    const source = makeFakeDataSource({ listObservations: async () => mixed, getObservation: async (id) => makeDetail({ id }) });
    renderCommand({}, source, "/command/map");
    const list = within(await screen.findByRole("region", { name: "Observations" }));
    await list.findByRole("button", { name: /demo item/ });
    fireEvent.click(screen.getByRole("checkbox", { name: "Synthetic" }));
    expect(list.queryByRole("button", { name: /demo item/ })).toBeNull();
    expect(list.getByRole("button", { name: /live item/ })).toBeInTheDocument();
  });

  it("shows the review panel beside the map, not over it, and links to the four lenses instead of embedding one", async () => {
    const view = setup("/command/map?obs=D-002");
    const panel = await screen.findByRole("complementary", { name: "Observation details" });
    expect(panel.className).not.toMatch(/fixed/);
    expect(within(panel).getByRole("link", { name: /View the four domain lenses/ })).toHaveAttribute("href", "/command/lenses?obs=D-002");
    expect(view.source.getDomainView).not.toHaveBeenCalled();
  });

  it("asks for a selection in the panel when none is chosen", async () => {
    setup("/command/map");
    await screen.findAllByRole("button", { name: /synthetic item D-001/ });
    expect(screen.getByText("Select an observation on the map or in the list to review it.")).toBeInTheDocument();
  });
});
