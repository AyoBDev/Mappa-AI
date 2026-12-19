import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Route, Routes } from "react-router-dom";
import type { HealthResponse } from "@/lib/schemas";
import { renderWithSource } from "@/test/render";
import { CommandHeader } from "./CommandHeader";

const READY: HealthResponse = {
  db: "ok",
  vision: { status: "ready", model: "grounding-dino-tiny", device: "mps" },
  publicAppUrl: "",
  lanIp: "192.168.0.6",
  certCoversLanIp: true,
  mapMode: "offline",
};

function setup(route: string, props: Partial<React.ComponentProps<typeof CommandHeader>> = {}) {
  return renderWithSource(
    <Routes>
      <Route path="*" element={<CommandHeader domain="government" health={READY} aiStatus="ready" aiReason={null} showDemoMode={false} {...props} />} />
    </Routes>,
    undefined,
    route,
  );
}

describe("CommandHeader navigation", () => {
  it("names the product Mappa AI and offers the three workspaces", () => {
    setup("/command");
    const nav = screen.getByRole("navigation", { name: "Workspaces" });
    expect(screen.getByText("Mappa AI")).toBeInTheDocument();
    expect(within(nav).getAllByRole("link").map((link) => link.textContent)).toEqual(["Live Capture", "Map & Review", "Domain Lenses & Ask AI"]);
  });

  it.each([
    ["/command", "Live Capture"],
    ["/command/map", "Map & Review"],
    ["/command/lenses", "Domain Lenses & Ask AI"],
    ["/command/lenses/packs", "Domain Lenses & Ask AI"],
  ])("marks only the current workspace on %s", (route, current) => {
    setup(route);
    const nav = screen.getByRole("navigation", { name: "Workspaces" });
    const marked = within(nav).getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page");
    expect(marked.map((link) => link.textContent)).toEqual([current]);
  });

  it("keeps the active domain when moving between workspaces", () => {
    setup("/command", { domain: "telecom" });
    const nav = screen.getByRole("navigation", { name: "Workspaces" });
    expect(within(nav).getByRole("link", { name: "Map & Review" })).toHaveAttribute("href", "/command/map?domain=telecom");
  });

  it("has a Reset demo link to the demo page, where the typed confirmation lives", () => {
    setup("/command");
    expect(screen.getByRole("link", { name: "Reset demo" })).toHaveAttribute("href", "/demo");
  });
});

describe("CommandHeader health chip", () => {
  it("shows the model, device, LAN address and TLS from the server", () => {
    setup("/command");
    expect(screen.getByText("Vision: grounding-dino-tiny (mps)")).toBeInTheDocument();
    expect(screen.getByText("LAN 192.168.0.6 · TLS OK")).toBeInTheDocument();
  });

  it("warns when the certificate does not cover the LAN address", () => {
    setup("/command", { health: { ...READY, certCoversLanIp: false } });
    expect(screen.getByText("LAN 192.168.0.6 · TLS: cert does not cover LAN IP")).toBeInTheDocument();
    expect(screen.queryByText(/TLS OK/)).toBeNull();
  });

  it("says AI VISION OFFLINE, with the reason on hover, when the AI is not ready", () => {
    setup("/command", { health: null, aiStatus: "offline", aiReason: "the model file is missing" });
    const chip = screen.getByText("AI VISION OFFLINE");
    expect(chip).toBeInTheDocument();
    expect(chip.closest("[title]")).toHaveAttribute("title", "the model file is missing");
    expect(screen.queryByText(/grounding-dino/)).toBeNull();
  });
});

describe("CommandHeader demo tag", () => {
  it("shows DEMO MODE while synthetic data is shown", () => {
    setup("/command", { showDemoMode: true });
    expect(screen.getByText("DEMO MODE")).toBeInTheDocument();
  });

  it("hides DEMO MODE otherwise", () => {
    setup("/command");
    expect(screen.queryByText("DEMO MODE")).toBeNull();
  });
});
