import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PhoneConnectionDeps } from "@/features/pairing/usePhoneConnection";
import type { CaptureSessionStatus } from "@/lib/schemas";
import { FakeVideoSource } from "@/test/fakeVideoSource";
import { fakeMap } from "@/test/fakeMaplibre";
import { makeDetail, makeObservation } from "@/test/fixtures";
import { makeFakeDataSource } from "@/test/render";
import { renderCommand } from "@/test/commandHarness";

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
  return renderCommand({}, source, route);
}

beforeEach(() => fakeMap.reset());

describe("Command header", () => {
  // Changed deliberately (Block U): the header now carries the product name and three workspace
  // tabs; the four domain tabs moved to the Domain Lenses workspace and the Live Capture select.
  it("shows the product name, three workspaces and honest offline status pills", async () => {
    setup();
    expect(screen.getByText("Mappa AI")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Live Field Stream");
    expect(screen.getAllByRole("link", { name: /Live Capture|Map & Review|Domain Lenses/ })).toHaveLength(3);
    expect(screen.getByRole("status", { name: "Stream: STREAM OFFLINE" })).toBeInTheDocument();
    expect(screen.queryByText("LIVE")).toBeNull();
    await screen.findByText("DEMO MODE");
  });

  // Changed deliberately (Block U): the Capture button became the inline Save observation card.
  it("enables Connect phone, and keeps Save observation disabled until an analysed frame exists", async () => {
    setup();
    expect(screen.getByRole("button", { name: "Connect phone" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Save observation" })).toBeDisabled();
    await screen.findByText("DEMO MODE");
  });

  it("shows DEMO MODE only while synthetic records are shown", async () => {
    setup();
    expect(await screen.findByText("DEMO MODE")).toBeInTheDocument();
  });

  it("does not show DEMO MODE for real records only", async () => {
    const { source } = setup([makeObservation({ id: "O-1", isSynthetic: false, label: "real item" })]);
    await waitFor(() => expect(source.listObservations).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.queryByText("DEMO MODE")).toBeNull();
  });

  it("keeps the active domain in the URL query", async () => {
    setup(seeds, "/command?domain=telecom");
    expect(screen.getByRole("combobox", { name: "Active domain pack" })).toHaveValue("telecom");
    await screen.findByText("DEMO MODE");
  });
});

describe("Command body", () => {
  it("is honest that video and AI are not connected yet", async () => {
    setup();
    expect(screen.getAllByText(/No phone connected/).length).toBeGreaterThan(0);
    expect(screen.getByRole("status", { name: /AI: / })).toBeInTheDocument();
    expect(screen.queryByText(/no hazards|safe/i)).toBeNull();
    await screen.findByText("DEMO MODE");
  });

  it("tells the operator what to do after a reload", async () => {
    setup();
    expect(
      screen.getByText("Reloaded? Click Connect phone and scan again. On the phone, tap Stop first."),
    ).toBeInTheDocument();
    await screen.findByText("DEMO MODE");
  });

  it("shows 5 synthetic pins, each tagged DEMO / SYNTHETIC, plus the list", async () => {
    setup(seeds, "/command/map");
    await screen.findAllByRole("button", { name: /synthetic item D-001/ });
    const pins = screen.getAllByRole("button", { name: /DEMO \/ SYNTHETIC$/ });
    expect(pins).toHaveLength(5);
    for (const pin of pins) expect(pin).toHaveTextContent("DEMO / SYNTHETIC");
    expect(fakeMap.markers).toHaveLength(5);
    expect(screen.getAllByRole("listitem").length).toBeGreaterThanOrEqual(5);
  });

  it("opens the drawer when a pin is clicked, and closes it", async () => {
    setup(seeds, "/command/map");
    await screen.findAllByRole("button", { name: /synthetic item D-003/ });
    const pin = screen.getAllByRole("button", { name: /synthetic item D-003.*DEMO \/ SYNTHETIC$/ })[0];
    fireEvent.click(pin);
    const drawer = await screen.findByRole("complementary", { name: "Observation details" });
    expect(await within(drawer).findByText("D-003")).toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("complementary", { name: "Observation details" })).toBeNull();
  });

  it("opens the drawer when a list item is clicked", async () => {
    setup(seeds, "/command/map");
    const item = await screen.findByRole("button", { name: /D-002 .*Needs review/ });
    fireEvent.click(item);
    expect(await screen.findByRole("complementary", { name: "Observation details" })).toBeInTheDocument();
  });

  it("shows Map unavailable while the list keeps working", async () => {
    setup(seeds, "/command/map");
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
    renderCommand({}, source, "/command/map");
    expect(await screen.findByText("Could not reach the Mappa server.")).toBeInTheDocument();
  });

  it("refreshes the list after a review in the drawer", async () => {
    const { source } = setup(seeds, "/command/map");
    fireEvent.click(await screen.findByRole("button", { name: /D-001 .*Needs review/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(source.listObservations).toHaveBeenCalledTimes(2));
  });
});


describe("Command phone connection", () => {
  const STARTED = Date.parse("2026-12-18T10:00:00Z");
  const POLL_MS = 2_000;
  const LAST_POINT = {
    capturedAt: null,
    receivedAt: "2026-12-18T10:00:01.000Z",
    latitude: 8.4966,
    longitude: 4.5421,
    accuracyM: 9,
    headingDeg: null,
  };

  function setupPhone() {
    vi.useFakeTimers();
    vi.setSystemTime(STARTED);
    const source = new FakeVideoSource();
    let serverStatus: CaptureSessionStatus = {
      sessionId: "s-1",
      status: "created",
      transport: null,
      deviceLabel: null,
      createdAt: new Date(STARTED).toISOString(),
      startedAt: null,
      endedAt: null,
      lastTelemetry: null,
    };
    const phoneDeps: PhoneConnectionDeps = {
      createSession: vi.fn(async () => ({
        sessionId: "s-1",
        pairingUrl: "https://192.168.0.10:5173/capture/tok",
        pairingCode: "123456",
        expiresAt: new Date(STARTED + 600_000).toISOString(),
      })),
      getSession: vi.fn(async () => serverStatus),
      endSession: vi.fn(async () => ({ ...serverStatus, status: "ended" as const })),
      createViewerSource: vi.fn(() => source),
      nowMs: () => Date.now(),
    };
    const view = renderCommand({ phoneDeps }, makeFakeDataSource({ listObservations: async () => seeds }), "/command");
    const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
    return {
      ...view,
      source,
      phoneDeps,
      pass,
      serverSays: (next: Partial<CaptureSessionStatus>) => {
        serverStatus = { ...serverStatus, ...next };
      },
    };
  }

  afterEach(() => vi.useRealTimers());

  it("shows the QR card in the video area after Connect phone, and stops the button being pressed twice", async () => {
    const phone = setupPhone();

    fireEvent.click(screen.getByRole("button", { name: "Connect phone" }));
    await phone.pass(0);

    expect(screen.getByRole("img", { name: /QR code/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect phone" })).toBeDisabled();
  });

  it("starts with the honest offline pills and no phone in the session card", async () => {
    const phone = setupPhone();
    await phone.pass(0);

    expect(screen.getByRole("status", { name: "Stream: STREAM OFFLINE" })).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "GPS: GPS OFFLINE" })).toBeInTheDocument();
    expect(screen.getByText(/Press Connect phone, then scan/)).toBeInTheDocument();
  });

  it("once the phone pairs, shows the video panel and the device, and LIVE only when frames arrive", async () => {
    const phone = setupPhone();
    fireEvent.click(screen.getByRole("button", { name: "Connect phone" }));
    await phone.pass(0);
    phone.serverSays({ status: "paired", transport: "webrtc_local", deviceLabel: "Galaxy test" });
    await phone.pass(POLL_MS);

    expect(screen.getByText("Galaxy test")).toBeInTheDocument();
    phone.source.setStatus("connected");
    expect(screen.getAllByRole("status", { name: "Stream: CONNECTING" }).length).toBeGreaterThan(0);
    expect(screen.queryByText("LIVE")).toBeNull();

    phone.source.frame();
    expect(screen.getAllByRole("status", { name: "Stream: LIVE" }).length).toBeGreaterThan(0);
  });

  it("shows the GPS state in the header from the phone's last position", async () => {
    const phone = setupPhone();
    fireEvent.click(screen.getByRole("button", { name: "Connect phone" }));
    await phone.pass(0);
    phone.serverSays({ status: "paired", transport: "webrtc_local", deviceLabel: "Galaxy test" });
    await phone.pass(POLL_MS);
    expect(screen.getByRole("status", { name: "GPS: GPS ACQUIRING" })).toBeInTheDocument();

    phone.serverSays({ lastTelemetry: { ...LAST_POINT, receivedAt: new Date(Date.now()).toISOString() } });
    await phone.pass(POLL_MS);

    expect(screen.getByRole("status", { name: "GPS: GPS LOCATED" })).toBeInTheDocument();
  });

  it("puts the phone's real position on the map as the device marker", async () => {
    const phone = setupPhone();
    fireEvent.click(screen.getByRole("button", { name: "Connect phone" }));
    await phone.pass(0);
    phone.serverSays({
      status: "paired",
      transport: "webrtc_local",
      deviceLabel: "Galaxy test",
      lastTelemetry: { ...LAST_POINT, receivedAt: new Date(Date.now()).toISOString() },
    });
    await phone.pass(POLL_MS);
    // The phone connection lives in the shell, so the map tab sees the same phone.
    fireEvent.click(screen.getByRole("link", { name: "Map & Review" }));

    const deviceMarker = fakeMap.markers.find((marker) => marker.element.getAttribute("aria-label") === "Capture device position");
    expect(deviceMarker?.lngLat).toEqual([4.5421, 8.4966]);
  });

  it("draws no device marker before the phone has sent a position", async () => {
    const phone = setupPhone();
    fireEvent.click(screen.getByRole("button", { name: "Connect phone" }));
    await phone.pass(0);
    phone.serverSays({ status: "paired", transport: "webrtc_local", deviceLabel: "Galaxy test" });
    await phone.pass(POLL_MS);
    fireEvent.click(screen.getByRole("link", { name: "Map & Review" }));

    expect(fakeMap.markers.some((marker) => marker.element.getAttribute("aria-label") === "Capture device position")).toBe(false);
  });

  it("keeps one device marker while the clock and polling tick", async () => {
    const phone = setupPhone();
    fireEvent.click(screen.getByRole("button", { name: "Connect phone" }));
    await phone.pass(0);
    phone.serverSays({
      status: "paired",
      transport: "webrtc_local",
      deviceLabel: "Galaxy test",
      lastTelemetry: { ...LAST_POINT, receivedAt: new Date(Date.now()).toISOString() },
    });
    await phone.pass(POLL_MS);
    // The phone connection lives in the shell, so the map tab sees the same phone.
    fireEvent.click(screen.getByRole("link", { name: "Map & Review" }));
    await phone.pass(POLL_MS * 4);

    const deviceMarkers = fakeMap.markers.filter((marker) => marker.element.getAttribute("aria-label") === "Capture device position");
    expect(deviceMarkers).toHaveLength(1);
  });

  it("End session puts the pills and the session card back to offline", async () => {
    const phone = setupPhone();
    fireEvent.click(screen.getByRole("button", { name: "Connect phone" }));
    await phone.pass(0);
    phone.serverSays({ status: "paired", transport: "webrtc_local", deviceLabel: "Galaxy test" });
    await phone.pass(POLL_MS);

    fireEvent.click(screen.getByRole("button", { name: "End session" }));
    await phone.pass(0);

    expect(phone.phoneDeps.endSession).toHaveBeenCalledWith("s-1");
    expect(screen.getByRole("status", { name: "Stream: STREAM OFFLINE" })).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "GPS: GPS OFFLINE" })).toBeInTheDocument();
    expect(screen.getByText(/Press Connect phone, then scan/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect phone" })).toBeEnabled();
  });
});
