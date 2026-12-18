import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeMap } from "@/test/fakeMaplibre";
import { makeDetail, makeObservation } from "@/test/fixtures";
import { makeFakeDataSource, renderWithSource } from "@/test/render";
import Command from "./Command";

vi.mock("maplibre-gl", async () => (await import("@/test/fakeMaplibre")).fakeMaplibreModule());
vi.mock("pmtiles", () => ({ Protocol: class { tile = vi.fn(); } }));

const seeds = ["D-001", "D-002", "D-003", "D-004", "D-005"].map((id, index) =>
  makeObservation({ id, label: `synthetic item ${id}`, observedAt: `2026-12-18T10:0${index}:00Z` }),
);

function setup(observations = seeds, route = "/command") {
  const source = makeFakeDataSource({
    listObservations: async () => observations,
    getObservation: async (id) => makeDetail({ id, label: `synthetic item ${id}` }),
  });
  return renderWithSource(<Command />, source, route);
}

beforeEach(() => fakeMap.reset());

describe("Command header", () => {
  it("shows the product name, four domain tabs and honest offline status pills", async () => {
    setup();
    expect(screen.getByText("Mappa · Infrastructure Intelligence")).toBeInTheDocument();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Government", "Insurance", "Telecom", "Emergency"]);
    expect(screen.getByRole("status", { name: "Stream: STREAM OFFLINE" })).toBeInTheDocument();
    expect(screen.queryByText("LIVE")).toBeNull();
    await screen.findAllByRole("button", { name: /synthetic item D-001/ });
  });

  it("disables Connect phone and Capture until a later block", async () => {
    setup();
    expect(screen.getByRole("button", { name: "Connect phone" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Capture" })).toBeDisabled();
    await screen.findAllByRole("button", { name: /synthetic item D-001/ });
  });

  it("shows DEMO MODE only while synthetic records are shown", async () => {
    setup();
    expect(await screen.findByText("DEMO MODE")).toBeInTheDocument();
  });

  it("does not show DEMO MODE for real records only", async () => {
    setup([makeObservation({ id: "O-1", isSynthetic: false, label: "real item" })]);
    await screen.findAllByRole("button", { name: /real item/ });
    expect(screen.queryByText("DEMO MODE")).toBeNull();
  });

  it("keeps the active domain in the URL query", async () => {
    setup(seeds, "/command?domain=telecom");
    expect(screen.getByRole("tab", { name: "Telecom" })).toHaveAttribute("aria-selected", "true");
    await screen.findAllByRole("button", { name: /synthetic item D-001/ });
  });
});

describe("Command body", () => {
  it("is honest that video and AI are not connected yet", async () => {
    setup();
    expect(screen.getByText(/No phone connected/)).toBeInTheDocument();
    expect(screen.getByText(/AI view/i)).toBeInTheDocument();
    expect(screen.queryByText(/no hazards|safe/i)).toBeNull();
    await screen.findAllByRole("button", { name: /synthetic item D-001/ });
  });

  it("shows 5 synthetic pins, each tagged DEMO / SYNTHETIC, plus the list", async () => {
    setup();
    await screen.findAllByRole("button", { name: /synthetic item D-001/ });
    const pins = screen.getAllByRole("button", { name: /DEMO \/ SYNTHETIC$/ });
    expect(pins).toHaveLength(5);
    for (const pin of pins) expect(pin).toHaveTextContent("DEMO / SYNTHETIC");
    expect(fakeMap.markers).toHaveLength(5);
    expect(screen.getAllByRole("listitem").length).toBeGreaterThanOrEqual(5);
  });

  it("opens the drawer when a pin is clicked, and closes it", async () => {
    setup();
    await screen.findAllByRole("button", { name: /synthetic item D-003/ });
    const pin = screen.getAllByRole("button", { name: /synthetic item D-003.*DEMO \/ SYNTHETIC$/ })[0];
    fireEvent.click(pin);
    const drawer = await screen.findByRole("complementary", { name: "Observation details" });
    expect(await within(drawer).findByText("D-003")).toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("complementary", { name: "Observation details" })).toBeNull();
  });

  it("opens the drawer when a list item is clicked", async () => {
    setup();
    const item = await screen.findByRole("button", { name: /D-002 .*Needs review/ });
    fireEvent.click(item);
    expect(await screen.findByRole("complementary", { name: "Observation details" })).toBeInTheDocument();
  });

  it("shows Map unavailable while the list keeps working", async () => {
    setup();
    await screen.findAllByRole("button", { name: /synthetic item D-001/ });
    act(() => fakeMap.emit("error", { error: new Error("style") }));
    expect(screen.getByText("Map unavailable")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /D-001 .*Needs review/ })).toBeInTheDocument();
  });

  it("shows a plain error when the observations cannot be loaded", async () => {
    const source = makeFakeDataSource({
      listObservations: async () => {
        throw new Error("Could not reach the Mappa server.");
      },
    });
    renderWithSource(<Command />, source, "/command");
    expect(await screen.findByText("Could not reach the Mappa server.")).toBeInTheDocument();
  });

  it("refreshes the list after a review in the drawer", async () => {
    const { source } = setup();
    fireEvent.click(await screen.findByRole("button", { name: /D-001 .*Needs review/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(source.listObservations).toHaveBeenCalledTimes(2));
  });
});
