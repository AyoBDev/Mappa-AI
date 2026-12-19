import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeDetection, makeInferenceResult } from "@/test/fakeVision";
import { fakeMap } from "@/test/fakeMaplibre";
import { setupLiveCommand } from "@/test/commandHarness";
import { ApiError } from "@/lib/api";

vi.mock("maplibre-gl", async () => (await import("@/test/fakeMaplibre")).fakeMaplibreModule());
vi.mock("pmtiles", () => ({ Protocol: class { tile = vi.fn(); } }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fakeMap.reset();
});

const POTHOLE = makeDetection({ detectionId: "det-pothole", label: "possible pothole", classKey: "pothole_key", score: 0.43 });
const PERSON = makeDetection({ detectionId: "det-person", label: "person", classKey: "person_key", score: 0.78, bbox: { x: 0.1, y: 0.1, width: 0.2, height: 0.5 } });
const TWO_DETECTIONS = makeInferenceResult({ inferenceId: "inf-9", inferenceMs: 640, detections: [POTHOLE, PERSON] });

/** Everything the founder's design shows as sample values. None of it is a fact about this app. */
const DESIGN_SAMPLE_VALUES = ["YOLO", "cuda", "MAP-492", "Pixel 8", "battery", "OBS-1043", "Ahmadu Bello", "Lagos", "road_pothole", "utility_pole", "storm_drain", "Overhead span", "Curbside runoff", "INF-8821", "6.4281", "3.4219"];

describe("Live Capture with no phone", () => {
  it("shows Connect phone, Use prerecorded clip and a disabled Infer frame button", async () => {
    const page = setupLiveCommand();
    await page.pass(0);
    expect(screen.getByRole("heading", { level: 1, name: "Live Field Stream" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect phone" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Use prerecorded clip" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Infer frame" })).toBeDisabled();
  });

  it("shows the honest offline pills and never LIVE", async () => {
    const page = setupLiveCommand();
    await page.pass(0);
    expect(screen.getByRole("status", { name: "Stream: STREAM OFFLINE" })).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "GPS: GPS OFFLINE" })).toBeInTheDocument();
    expect(screen.queryByText("LIVE")).toBeNull();
  });

  it("explains how to connect in the session card, and has nothing to end", async () => {
    const page = setupLiveCommand();
    await page.pass(0);
    expect(screen.getByText(/Press Connect phone, then scan/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "End session" })).toBeNull();
  });

  it("cannot save, and says why", async () => {
    const page = setupLiveCommand();
    await page.pass(0);
    expect(screen.getByRole("button", { name: "Save observation" })).toBeDisabled();
    expect(screen.getByText("Connect a phone and wait for an analysed frame to save an observation.")).toBeInTheDocument();
  });

  it("shows the QR card after Connect phone, and the code in the session card", async () => {
    const page = setupLiveCommand();
    fireEvent.click(screen.getByRole("button", { name: "Connect phone" }));
    await page.pass(0);
    expect(screen.getByRole("img", { name: /QR code/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect phone" })).toBeDisabled();
    expect(screen.getByText(/^Code 123456 · Expires \d{2}:\d{2}$/)).toBeInTheDocument();
  });
});

describe("Live Capture with a live stream", () => {
  it("shows live video full size with the waiting text until the first analysed frame", async () => {
    const page = setupLiveCommand();
    fireEvent.click(screen.getByRole("button", { name: "Connect phone" }));
    await page.pass(0);
    await page.pass(2_000);
    page.videoSource.setStatus("connected");
    expect(screen.getByText("Waiting for the first analysed frame…")).toBeInTheDocument();
    expect(screen.getByTestId("live-stage")).toContainElement(page.videoSource.video);
  });

  it("shows the analysed frame on the stage, with the real session code, device and inference time", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS });
    await page.goLive();
    const stage = screen.getByTestId("live-stage");
    expect(within(stage).getByRole("img", { name: "Analysed frame" })).toHaveAttribute("src", "blob:analysed");
    expect(screen.getByText("SESSION 123456 · Galaxy test")).toBeInTheDocument();
    expect(screen.getByText(/^INF-9 · 640 ms · analysed \d\.\d s ago$/)).toBeInTheDocument();
    expect(within(screen.getByTestId("live-inset")).getByRole("status")).toHaveTextContent("LIVE");
    expect(screen.getByRole("status", { name: "Stream: LIVE" })).toBeInTheDocument();
  });

  it("shows the real transport beside the stream pill", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS });
    await page.goLive();
    expect(screen.getByText(/^WebRTC( · \d+ fps)?$/)).toBeInTheDocument();
  });

  it("uses the phone as the device name when the phone gave none", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS, deviceLabel: null });
    await page.goLive();
    expect(screen.getByText("SESSION 123456 · phone")).toBeInTheDocument();
  });

  it("shows none of the design's sample values anywhere on the page", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS, withGps: true });
    await page.goLive();
    const text = document.body.textContent ?? "";
    expect(DESIGN_SAMPLE_VALUES.filter((sample) => text.includes(sample))).toEqual([]);
  });

  it("lists the detections under the stage, best score first, after the whole frame", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS });
    await page.goLive();
    const strip = screen.getByRole("list", { name: "Detections on the analysed frame" });
    const items = within(strip).getAllByRole("button");
    expect(items.map((item) => item.querySelector(".type-body")?.textContent)).toEqual(["Whole frame", "person_key", "pothole_key"]);
  });

  it("analyses a frame at once when Infer frame is pressed, and lets go of a held frame", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS });
    await page.goLive();
    const before = vi.mocked(page.visionDeps.inferFrame).mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Infer frame" }));
    await page.pass(0);
    expect(vi.mocked(page.visionDeps.inferFrame).mock.calls.length).toBe(before + 1);
  });

  it("selects the box when its strip item is clicked, and the strip item when the box is clicked", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS });
    await page.goLive();
    const strip = screen.getByRole("list", { name: "Detections on the analysed frame" });

    fireEvent.click(within(strip).getByRole("button", { name: /^pothole_key/ }));
    expect(screen.getByRole("button", { name: "pothole_key, model score 0.43" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "person_key, model score 0.78" }));
    expect(within(strip).getByRole("button", { name: /^person_key/ })).toHaveAttribute("aria-pressed", "true");
    expect(within(strip).getByRole("button", { name: /^pothole_key/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("shows six detections and +N more for the rest", async () => {
    const many = Array.from({ length: 7 }, (_, index) => makeDetection({ detectionId: `d${index}`, label: `thing ${index}`, score: 0.3 + index / 100 }));
    const page = setupLiveCommand({ result: makeInferenceResult({ detections: many }) });
    await page.goLive();
    const strip = screen.getByRole("list", { name: "Detections on the analysed frame" });
    expect(within(strip).getAllByRole("button")).toHaveLength(7); // whole frame + 6
    expect(within(strip).getByText("+1 more")).toBeInTheDocument();
  });

  it("collapses the event timeline to five rows with Show all", async () => {
    const many = Array.from({ length: 7 }, (_, index) => makeDetection({ detectionId: `d${index}`, label: `thing ${index}`, score: 0.3 + index / 100 }));
    const page = setupLiveCommand({ result: makeInferenceResult({ detections: many }) });
    await page.goLive();
    const timeline = screen.getByRole("region", { name: "Event timeline" });
    expect(within(timeline).getAllByRole("listitem")).toHaveLength(5);
    fireEvent.click(within(timeline).getByRole("button", { name: /Show all/ }));
    expect(within(timeline).getAllByRole("listitem").length).toBeGreaterThan(5);
  });
});

describe("Live Capture session card", () => {
  it("says No GPS fix without telemetry, and never shows a battery", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS });
    await page.goLive();
    expect(screen.getByText("No GPS fix")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/battery/i);
  });

  it("shows the phone's last position to five decimals", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS, withGps: true });
    await page.goLive();
    expect(screen.getByText("8.49660, 4.54210")).toBeInTheDocument();
    expect(screen.getByText("±12 m")).toBeInTheDocument();
  });

  it("ends the session with End session and goes back to no phone", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS });
    await page.goLive();
    fireEvent.click(screen.getByRole("button", { name: "End session" }));
    await page.pass(0);
    expect(page.phoneDeps.endSession).toHaveBeenCalledWith("s-1");
    expect(screen.getByRole("status", { name: "Stream: STREAM OFFLINE" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect phone" })).toBeEnabled();
  });

  // Found on the real phone (19 Dec): End session pressed while the API was restarting looked
  // ended on the laptop, but the server kept the session and the phone kept its camera on.
  it("keeps the session and says so when End session does not reach the server", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS });
    await page.goLive();
    vi.mocked(page.phoneDeps.endSession).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    fireEvent.click(screen.getByRole("button", { name: "End session" }));
    await page.pass(0);

    expect(screen.getByRole("alert")).toHaveTextContent("Could not end the session: the server did not answer. Try again.");
    expect(screen.getByRole("button", { name: "End session" })).toBeEnabled();
    expect(screen.queryByRole("status", { name: "Stream: STREAM OFFLINE" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "End session" }));
    await page.pass(0);
    expect(page.phoneDeps.endSession).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: "Connect phone" })).toBeEnabled();
    expect(screen.queryByText(/Could not end the session/)).toBeNull();
  });

  it("treats a session the server no longer knows as ended", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS });
    await page.goLive();
    vi.mocked(page.phoneDeps.endSession).mockRejectedValueOnce(new ApiError("not_found", "Capture session not found.", 404));
    fireEvent.click(screen.getByRole("button", { name: "End session" }));
    await page.pass(0);

    expect(screen.getByRole("button", { name: "Connect phone" })).toBeEnabled();
    expect(screen.queryByText(/Could not end the session/)).toBeNull();
  });
});

describe("Live Capture save observation", () => {
  const saveButton = () => screen.getByRole("button", { name: "Save observation" });

  it("starts on the whole frame and follows the selected detection", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS });
    await page.goLive();
    expect(screen.getByText("Whole frame", { selector: "header span" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "pothole_key, model score 0.43" }));
    expect(screen.getByText("possible pothole · 0.43", { selector: "header span" })).toBeInTheDocument();
  });

  it("holds the analysed frame while a detection is selected, and resumes on request", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS });
    await page.goLive();
    fireEvent.click(screen.getByRole("button", { name: "pothole_key, model score 0.43" }));
    expect(screen.getByText(/Holding this frame/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Resume live analysis" }));
    expect(screen.queryByText(/Holding this frame/)).toBeNull();
  });

  it("saves the selected detection from the analysed frame, with the note, and shows the banner", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS, withGps: true });
    await page.goLive();
    fireEvent.click(screen.getByRole("button", { name: "pothole_key, model score 0.43" }));
    fireEvent.change(screen.getByRole("textbox", { name: /Field note/ }), { target: { value: "Water in the hole" } });
    fireEvent.click(saveButton());
    await page.pass(0);

    expect(page.captureDep).toHaveBeenCalledTimes(1);
    const [target, context] = page.captureDep.mock.calls[0];
    expect(target).toMatchObject({ inferenceId: "inf-9", detectionId: "det-pothole", label: "possible pothole" });
    // The very frame the model analysed, not a new grab from the live video.
    expect(target.blob).toBe(page.analysedBlob);
    expect(context).toMatchObject({ captureSessionId: "s-1", note: "Water in the hole" });
    expect(screen.getByRole("status", { name: "Save result" })).toHaveTextContent("Saved obs-new · Needs review");
    expect(screen.getByRole("link", { name: "Open in map" })).toHaveAttribute("href", "/command/map?obs=obs-new");
    expect(screen.queryByText(/Holding this frame/)).toBeNull();
  });

  it("saves the whole frame when nothing is selected", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS, withGps: true });
    await page.goLive();
    fireEvent.click(saveButton());
    await page.pass(0);
    expect(page.captureDep.mock.calls[0][0]).toMatchObject({ detectionId: null, label: "Whole frame" });
  });

  it("asks for manual coordinates only when the phone has no recent GPS fix, and sends them", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS });
    await page.goLive();
    fireEvent.change(screen.getByLabelText(/Manual lat/), { target: { value: "8.5" } });
    fireEvent.change(screen.getByLabelText(/Manual lon/), { target: { value: "4.5" } });
    fireEvent.click(saveButton());
    await page.pass(0);
    expect(page.captureDep.mock.calls[0][1]).toMatchObject({ manualLocation: { latitude: 8.5, longitude: 4.5 } });
  });

  // Found on the real phone (19 Dec): an old "Saved" banner stayed up after a later try that never
  // reached the server, so it looked like the new observation was saved.
  it("drops the last Saved banner when a later save is blocked by a half-typed location", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS });
    await page.goLive();
    fireEvent.click(saveButton());
    await page.pass(0);
    expect(screen.getByRole("status", { name: "Save result" })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Manual lat/), { target: { value: "8.5" } });
    fireEvent.click(saveButton());
    await page.pass(0);

    expect(page.captureDep).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Save result" })).toBeNull();
  });

  it("drops the last Saved banner when another detection is picked or a new frame is asked for", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS, withGps: true });
    await page.goLive();
    fireEvent.click(saveButton());
    await page.pass(0);
    expect(screen.getByRole("status", { name: "Save result" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "pothole_key, model score 0.43" }));
    expect(screen.queryByRole("status", { name: "Save result" })).toBeNull();

    fireEvent.click(saveButton());
    await page.pass(0);
    expect(screen.getByRole("status", { name: "Save result" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Infer frame" }));
    expect(screen.queryByRole("status", { name: "Save result" })).toBeNull();
  });

  it("hides the manual coordinates while the phone has a recent GPS fix", async () => {
    const page = setupLiveCommand({ result: TWO_DETECTIONS, withGps: true });
    await page.goLive();
    expect(screen.queryByLabelText(/Manual lat/)).toBeNull();
  });

  it("shows the server's reason on failure and keeps the note", async () => {
    const page = setupLiveCommand({
      result: TWO_DETECTIONS,
      withGps: true,
      capture: async () => {
        throw new Error("the inference does not belong to this session.");
      },
    });
    await page.goLive();
    fireEvent.change(screen.getByRole("textbox", { name: /Field note/ }), { target: { value: "Keep me" } });
    fireEvent.click(saveButton());
    await page.pass(0);
    expect(screen.getByRole("alert")).toHaveTextContent("Not saved: the inference does not belong to this session.");
    expect(screen.getByRole("textbox", { name: /Field note/ })).toHaveValue("Keep me");
    expect(screen.queryByRole("link", { name: "Open in map" })).toBeNull();
  });
});
