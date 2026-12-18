import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jsonResponse } from "@/test/fixtures";
import { MemoryRouter } from "react-router-dom";
import Demo from "./Demo";

// Demo contains a Link back to /command, so it needs a router around it.
const renderDemo = () =>
  render(
    <MemoryRouter>
      <Demo />
    </MemoryRouter>,
  );

const HEALTH = {
  db: "ok",
  vision: { status: "ready", model: "grounding-dino-tiny", device: "mps" },
  publicAppUrl: "https://192.168.0.10:5173",
  lanIp: "192.168.0.10",
  certCoversLanIp: true,
  mapMode: "offline",
};

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn(async (input: RequestInfo | URL) =>
    String(input).includes("/api/health") ? jsonResponse(HEALTH) : jsonResponse({ reset: true, includeLiveCaptures: false }),
  );
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("Demo page checklist", () => {
  it("shows the health checklist from /api/health", async () => {
    renderDemo();
    expect(await screen.findByText("Database")).toBeInTheDocument();
    expect(screen.getByText("grounding-dino-tiny on mps")).toBeInTheDocument();
    expect(screen.getByText("192.168.0.10")).toBeInTheDocument();
    expect(screen.getByText("Certificate covers LAN IP")).toBeInTheDocument();
    expect(screen.getByText("offline")).toBeInTheDocument();
  });

  it("says plainly when the server cannot be reached", async () => {
    fetchMock.mockImplementation(async () => {
      throw new TypeError("Failed to fetch");
    });
    renderDemo();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not reach the Mappa server.");
  });
});

describe("Demo page reset", () => {
  it("keeps Reset disabled until RESET DEMO is typed exactly", async () => {
    renderDemo();
    await screen.findByText("Database");
    const reset = screen.getByRole("button", { name: "Reset demo data" });
    expect(reset).toBeDisabled();
    const box = screen.getByLabelText(/Type RESET DEMO to confirm/);
    fireEvent.change(box, { target: { value: "reset demo" } });
    expect(reset).toBeDisabled();
    fireEvent.change(box, { target: { value: "RESET DEMO" } });
    expect(reset).toBeEnabled();
  });

  it("posts the confirmation phrase and reports success", async () => {
    renderDemo();
    await screen.findByText("Database");
    fireEvent.change(screen.getByLabelText(/Type RESET DEMO to confirm/), { target: { value: "RESET DEMO" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset demo data" }));
    expect(await screen.findByText("Demo data was reset.")).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes("/api/demo/reset"))!;
    expect(JSON.parse(String(call[1].body))).toEqual({ confirm: "RESET DEMO", includeLiveCaptures: false });
    expect(screen.getByLabelText(/Type RESET DEMO to confirm/)).toHaveValue("");
  });

  it("can also delete live captures when asked", async () => {
    renderDemo();
    await screen.findByText("Database");
    fireEvent.click(screen.getByLabelText("Also delete live captures"));
    fireEvent.change(screen.getByLabelText(/Type RESET DEMO to confirm/), { target: { value: "RESET DEMO" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset demo data" }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/api/demo/reset"))).toBe(true));
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes("/api/demo/reset"))!;
    expect(JSON.parse(String(call[1].body)).includeLiveCaptures).toBe(true);
  });

  it("shows the server's error when the reset fails", async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) =>
      String(input).includes("/api/health")
        ? jsonResponse(HEALTH)
        : jsonResponse({ error: { code: "confirmation_required", message: "Send the phrase.", requestId: "r1" } }, 400),
    );
    renderDemo();
    await screen.findByText("Database");
    fireEvent.change(screen.getByLabelText(/Type RESET DEMO to confirm/), { target: { value: "RESET DEMO" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset demo data" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Send the phrase.");
  });
});
