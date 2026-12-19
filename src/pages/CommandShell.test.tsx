import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { setupLiveCommand, READY_HEALTH } from "@/test/commandHarness";
import { fakeMap } from "@/test/fakeMaplibre";

vi.mock("maplibre-gl", async () => (await import("@/test/fakeMaplibre")).fakeMaplibreModule());
vi.mock("pmtiles", () => ({ Protocol: class { tile = vi.fn(); } }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fakeMap.reset();
});

const nav = () => screen.getByRole("navigation", { name: "Workspaces" });
const goTo = (name: string) => fireEvent.click(within(nav()).getByRole("link", { name }));
const currentTab = () => within(nav()).getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page").map((link) => link.textContent);

describe("Command shell: three workspaces", () => {
  it("opens on Live Capture, and the tabs move between the three workspaces", async () => {
    const page = setupLiveCommand();
    await page.pass(0);
    expect(currentTab()).toEqual(["Live Capture"]);

    goTo("Map & Review");
    expect(currentTab()).toEqual(["Map & Review"]);

    goTo("Domain Lenses & Ask AI");
    expect(currentTab()).toEqual(["Domain Lenses & Ask AI"]);

    goTo("Live Capture");
    expect(currentTab()).toEqual(["Live Capture"]);
  });

  it("sets the browser tab title for each workspace", async () => {
    const page = setupLiveCommand();
    await page.pass(0);
    expect(document.title).toBe("Mappa AI · Live Capture");
    goTo("Map & Review");
    expect(document.title).toBe("Mappa AI · Map & Review");
    goTo("Domain Lenses & Ask AI");
    expect(document.title).toBe("Mappa AI · Domain Lenses & Ask AI");
  });

  it("keeps one phone connection and one vision loop when switching tabs mid-stream", async () => {
    const page = setupLiveCommand();
    await page.goLive();
    expect(page.visionDeps.inferFrame).toHaveBeenCalled();
    const connections = vi.mocked(page.phoneDeps.createViewerSource).mock.calls.length;
    expect(connections).toBe(1);

    goTo("Map & Review");
    await page.pass(0);
    goTo("Domain Lenses & Ask AI");
    await page.pass(0);
    goTo("Live Capture");
    await page.pass(0);

    expect(page.phoneDeps.createViewerSource).toHaveBeenCalledTimes(1);
    expect(page.phoneDeps.createSession).toHaveBeenCalledTimes(1);
    expect(page.videoSource.stop).not.toHaveBeenCalled();
    expect(page.phoneDeps.endSession).not.toHaveBeenCalled();
    // The video is still the same element, still in the page.
    expect(screen.getByTestId("live-inset")).toContainElement(page.videoSource.video);
  });

  it("keeps analysing frames while another workspace is open", async () => {
    const page = setupLiveCommand();
    await page.goLive();
    goTo("Map & Review");
    const before = vi.mocked(page.visionDeps.inferFrame).mock.calls.length;
    page.videoSource.frame();
    await page.pass(1_000);
    page.videoSource.frame();
    await page.pass(1_000);
    expect(vi.mocked(page.visionDeps.inferFrame).mock.calls.length).toBeGreaterThan(before);
  });
});

describe("Command shell: health chip", () => {
  it("shows the model and device from the server, and the LAN address with TLS OK", async () => {
    const page = setupLiveCommand();
    await page.pass(0);
    expect(screen.getByText("Vision: grounding-dino-tiny (mps)")).toBeInTheDocument();
    expect(screen.getByText("LAN 192.168.0.6 · TLS OK")).toBeInTheDocument();
  });

  it("warns when the certificate does not cover the LAN address", async () => {
    const page = setupLiveCommand({ health: { ...READY_HEALTH, certCoversLanIp: false } });
    await page.pass(0);
    expect(screen.getByText("LAN 192.168.0.6 · TLS: cert does not cover LAN IP")).toBeInTheDocument();
  });

  it("says AI VISION OFFLINE when the server cannot be reached", async () => {
    const page = setupLiveCommand({
      getHealth: async () => {
        throw new ApiError("network_error", "Could not reach the Mappa server.", 0);
      },
    });
    await page.pass(0);
    // Twice: the header chip and the AI status pill say the same real status.
    expect(screen.getAllByText("AI VISION OFFLINE")).toHaveLength(2);
    expect(screen.queryByText(/Vision: grounding-dino/)).toBeNull();
  });

  it("has a Reset demo link to the demo page", async () => {
    const page = setupLiveCommand();
    await page.pass(0);
    expect(screen.getByRole("link", { name: "Reset demo" })).toHaveAttribute("href", "/demo");
  });
});

describe("Command shell: one active domain", () => {
  it("shares the domain between the Live Capture select and the lens cards", async () => {
    const page = setupLiveCommand();
    await page.pass(0);
    const select = screen.getByRole("combobox", { name: "Active domain pack" });
    expect(select).toHaveValue("government");

    fireEvent.change(select, { target: { value: "telecom" } });
    goTo("Domain Lenses & Ask AI");

    expect(screen.getByRole("button", { name: "Show Telecom lens" })).toHaveAttribute("aria-pressed", "true");
  });

  it("changes the select when a lens card is chosen", async () => {
    const page = setupLiveCommand({ route: "/command/lenses" });
    await page.pass(0);
    await page.pass(0);
    fireEvent.click(screen.getByRole("button", { name: "Show Insurance lens" }));
    goTo("Live Capture");
    expect(screen.getByRole("combobox", { name: "Active domain pack" })).toHaveValue("insurance");
  });

  it("reads the domain from the URL", async () => {
    const page = setupLiveCommand({ route: "/command?domain=emergency" });
    await page.pass(0);
    expect(screen.getByRole("combobox", { name: "Active domain pack" })).toHaveValue("emergency");
  });
});
