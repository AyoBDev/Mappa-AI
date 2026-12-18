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
});
