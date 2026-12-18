import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jsonResponse } from "@/test/fixtures";
import { MemoryRouter } from "react-router-dom";
import Demo from "./Demo";

// Demo contains a Link back to /command, so it needs a router around it.
import type { DemoChecksDeps } from "@/features/demo/useDemoChecklist";
import { makeInferenceResult } from "@/test/fakeVision";

const HEALTH = {
  db: "ok",
  vision: { status: "ready", model: "grounding-dino-tiny", device: "mps" },
  publicAppUrl: "https://192.168.0.10:5173",
  lanIp: "192.168.0.10",
  certCoversLanIp: true,
  mapMode: "offline",
};

let fetchMock: ReturnType<typeof vi.fn>;

function checkDeps(overrides: Partial<DemoChecksDeps> = {}): DemoChecksDeps {
  return {
    isMapFilePresent: vi.fn(async () => true),
    isClipAvailable: vi.fn(async () => true),
    loadTransportLabel: vi.fn(async () => "No session yet"),
    warmUp: {
      listPhotos: vi.fn(async () => ["images 1.jpeg"]),
      fetchPhoto: vi.fn(async () => new Blob(["jpeg"], { type: "image/jpeg" })),
      infer: vi.fn(async () => makeInferenceResult({ inferenceMs: 1190, computeDevice: "mps" })),
      now: () => "2026-12-18T10:00:00.000Z",
    },
    ...overrides,
  };
}

// Demo contains a Link back to /command, so it needs a router around it.
const renderDemo = (deps: DemoChecksDeps = checkDeps()) =>
  render(
    <MemoryRouter>
      <Demo checks={deps} />
    </MemoryRouter>,
  );

beforeEach(() => {
  fetchMock = vi.fn(async (input: RequestInfo | URL) =>
    String(input).includes("/api/health") ? jsonResponse(HEALTH) : jsonResponse({ reset: true, includeLiveCaptures: false }),
  );
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const rowText = (label: string) => screen.getByText(label).closest("li")!.textContent ?? "";

describe("Demo page checklist", () => {
  it("shows each pre-flight check with PASS or FAIL in plain words", async () => {
    renderDemo();
    expect(await screen.findByText("Database reachable")).toBeInTheDocument();
    await waitFor(() => expect(rowText("AI model ready")).toContain("PASS"));
    expect(rowText("AI model ready")).toContain("grounding-dino-tiny on mps");
    expect(rowText("Certificate covers the LAN IP")).toContain("PASS");
    expect(rowText("Map file present")).toContain("PASS");
    expect(rowText("Current transport")).toContain("No session yet");
  });

  it("shows the phone URL large", async () => {
    renderDemo();
    expect(await screen.findByRole("heading", { name: "https://192.168.0.10:5173" })).toBeInTheDocument();
  });

  it("says FAIL, in words, for what is wrong", async () => {
    fetchMock.mockImplementation(async () => jsonResponse({ ...HEALTH, certCoversLanIp: false, publicAppUrl: "" }));
    renderDemo(checkDeps({ isMapFilePresent: vi.fn(async () => false) }));
    await waitFor(() => expect(rowText("Certificate covers the LAN IP")).toContain("FAIL"));
    expect(rowText("Map file present")).toContain("FAIL");
    expect(rowText("Phone URL")).toContain("FAIL");
    expect(screen.getByText(/checks? not passing/i)).toBeInTheDocument();
  });

  it("says plainly when the server cannot be reached", async () => {
    fetchMock.mockImplementation(async () => {
      throw new TypeError("Failed to fetch");
    });
    renderDemo();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not reach the Mappa server.");
    expect(rowText("Database reachable")).toContain("FAIL");
  });

  it("says all required checks pass once the model is warm", async () => {
    renderDemo();
    await screen.findByText("Database reachable");
    expect(screen.queryByText("All required checks pass")).toBeNull();

    fireEvent.click(await screen.findByRole("button", { name: "Run test inference" }));

    expect(await screen.findByText("All required checks pass")).toBeInTheDocument();
    expect(rowText("AI model warm")).toContain("1190 ms");
  });

  it("sends the first demo photo when Run test inference is pressed", async () => {
    const deps = checkDeps();
    renderDemo(deps);
    fireEvent.click(await screen.findByRole("button", { name: "Run test inference" }));
    await waitFor(() => expect(deps.warmUp.fetchPhoto).toHaveBeenCalledWith("images 1.jpeg"));
  });

  it("shows why the warm-up failed", async () => {
    const deps = checkDeps();
    deps.warmUp.listPhotos = vi.fn(async () => []);
    renderDemo(deps);
    fireEvent.click(await screen.findByRole("button", { name: "Run test inference" }));
    expect(await screen.findByText("No photos in public/demo/photos")).toBeInTheDocument();
  });

  it("offers the prerecorded clip through a link when the clip exists", async () => {
    renderDemo();
    const link = await screen.findByRole("link", { name: "Open the command centre with the prerecorded clip" });
    expect(link).toHaveAttribute("href", "/command?source=clip");
  });

  it("disables the clip link and says how to add a clip when it is missing", async () => {
    renderDemo(checkDeps({ isClipAvailable: vi.fn(async () => false) }));
    await waitFor(() => expect(rowText("Prerecorded clip (fallback)")).toContain("FAIL"));
    expect(screen.queryByRole("link", { name: /prerecorded clip/i })).toBeNull();
    expect(screen.getAllByText("Add a real clip at public/demo/clip.mp4").length).toBeGreaterThan(0);
  });
});

describe("Demo page reset", () => {
  it("does not delete the founder's own live captures unless asked", async () => {
    renderDemo();
    await screen.findByText("Database reachable");
    expect(screen.getByLabelText("Also delete my live captures")).not.toBeChecked();
  });

  it("keeps Reset disabled until RESET DEMO is typed exactly", async () => {
    renderDemo();
    await screen.findByText("Database reachable");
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
    await screen.findByText("Database reachable");
    fireEvent.change(screen.getByLabelText(/Type RESET DEMO to confirm/), { target: { value: "RESET DEMO" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset demo data" }));
    expect(await screen.findByText("Demo data was reset.")).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes("/api/demo/reset"))!;
    expect(JSON.parse(String(call[1].body))).toEqual({ confirm: "RESET DEMO", includeLiveCaptures: false });
    expect(screen.getByLabelText(/Type RESET DEMO to confirm/)).toHaveValue("");
  });

  it("can also delete live captures when asked", async () => {
    renderDemo();
    await screen.findByText("Database reachable");
    fireEvent.click(screen.getByLabelText("Also delete my live captures"));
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
    await screen.findByText("Database reachable");
    fireEvent.change(screen.getByLabelText(/Type RESET DEMO to confirm/), { target: { value: "RESET DEMO" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset demo data" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Send the phrase.");
  });
});
