import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { GOOD_FIX, PHONE_SECRET, SESSION_ID, makeCaptureDeps } from "@/test/fakeCapture";
import Capture from "./Capture";

const NOT_SECURE_MESSAGE =
  "This page is not secure, so the camera cannot open. Trust the laptop certificate (see setup).";
const EXPIRED_MESSAGE = "This link has expired. Ask for a new code.";
const ABOUT_ELEVEN_METRES = 0.0001;

type Harness = ReturnType<typeof makeCaptureDeps>;

function renderCapture(harness: Harness) {
  return render(
    <MemoryRouter initialEntries={["/capture/link-token"]}>
      <Routes>
        <Route path="/capture/:token" element={<Capture deps={harness.deps} />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function joined(harness: Harness) {
  renderCapture(harness);
  fireEvent.click(screen.getByRole("button", { name: "Join" }));
  await screen.findByText("Camera is on");
}

function notAllowed() {
  return new DOMException("Permission denied", "NotAllowedError");
}

describe("before joining", () => {
  it("asks to join and explains what is and is not collected", () => {
    renderCapture(makeCaptureDeps());

    expect(screen.getByRole("heading", { name: "Join Mappa session?" })).toBeInTheDocument();
    expect(screen.getByText(/camera only, no audio/i)).toBeInTheDocument();
    expect(screen.getByText(/location/i)).toBeInTheDocument();
    expect(screen.getByText(/video is not recorded/i)).toBeInTheDocument();
  });

  it("opens nothing until Join is tapped", () => {
    const harness = makeCaptureDeps();
    renderCapture(harness);

    expect(harness.deps.pair).not.toHaveBeenCalled();
    expect(harness.deps.openCamera).not.toHaveBeenCalled();
    expect(harness.deps.watchPosition).not.toHaveBeenCalled();
  });
});

describe("an insecure page", () => {
  it("explains the problem and shows no camera or join controls", () => {
    const harness = makeCaptureDeps({ canUseCamera: () => false });
    renderCapture(harness);

    expect(screen.getByText(NOT_SECURE_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Join" })).toBeNull();
    expect(screen.queryByText("Camera is on")).toBeNull();
    expect(harness.deps.openCamera).not.toHaveBeenCalled();
    expect(harness.deps.pair).not.toHaveBeenCalled();
  });
});

describe("joining", () => {
  it("pairs with the link token, then opens the camera and starts publishing", async () => {
    const harness = makeCaptureDeps();

    await joined(harness);

    expect(harness.deps.pair).toHaveBeenCalledWith({ token: "link-token" }, "Test phone");
    expect(harness.deps.openCamera).toHaveBeenCalledTimes(1);
    expect(harness.deps.createPublisher).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: SESSION_ID, phoneSecret: PHONE_SECRET, stream: harness.camera.stream }),
    );
    expect(harness.publisher.start).toHaveBeenCalled();
  });

  it("shows the negotiated camera resolution", async () => {
    await joined(makeCaptureDeps());

    expect(screen.getByText(/1280 × 720/)).toBeInTheDocument();
  });

  it("keeps the screen awake while joined and releases it on stop", async () => {
    const harness = makeCaptureDeps();
    await joined(harness);
    expect(harness.deps.keepScreenOn).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Stop" }));

    expect(harness.releaseScreen).toHaveBeenCalled();
  });

  it("shows the server's message and never opens the camera when pairing is refused", async () => {
    const harness = makeCaptureDeps({
      pair: vi.fn(async () => {
        throw new ApiError("pairing_expired", EXPIRED_MESSAGE, 410);
      }),
    });
    renderCapture(harness);

    fireEvent.click(screen.getByRole("button", { name: "Join" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(EXPIRED_MESSAGE);
    expect(harness.deps.openCamera).not.toHaveBeenCalled();
    expect(harness.deps.watchPosition).not.toHaveBeenCalled();
  });
});

describe("stream status", () => {
  it("shows Connecting, then Live, Reconnecting and Stopped as the publisher reports them", async () => {
    const harness = makeCaptureDeps();
    await joined(harness);
    expect(screen.getByRole("status", { name: "Stream: CONNECTING" })).toBeInTheDocument();

    harness.publisherStatus("live");
    expect(screen.getByRole("status", { name: "Stream: LIVE" })).toBeInTheDocument();

    harness.publisherStatus("reconnecting");
    expect(screen.getByRole("status", { name: "Stream: RECONNECTING" })).toBeInTheDocument();

    harness.publisherStatus("stopped");
    expect(screen.getByRole("status", { name: "Stream: STOPPED" })).toBeInTheDocument();
  });

  it("tells the person to try the fallback when the connection fails for good", async () => {
    const harness = makeCaptureDeps();
    await joined(harness);
    Object.defineProperty(harness.publisher, "failureMessage", { value: "Connection failed, try the fallback" });

    harness.publisherStatus("failed");

    expect(screen.getByRole("alert")).toHaveTextContent("Connection failed, try the fallback");
    expect(screen.queryByRole("status", { name: "Stream: LIVE" })).toBeNull();
  });
});

describe("the camera is refused", () => {
  async function deniedHarness() {
    const harness = makeCaptureDeps();
    vi.mocked(harness.deps.openCamera).mockRejectedValueOnce(notAllowed());
    renderCapture(harness);
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    await screen.findByRole("alert");
    return harness;
  }

  it("explains how to allow it on iPhone and on Chrome, and shows no camera-on indicator", async () => {
    await deniedHarness();

    const instructions = screen.getByRole("alert");
    expect(instructions).toHaveTextContent("Settings › Safari › Camera");
    expect(instructions).toHaveTextContent(/site settings/i);
    expect(screen.queryByText("Camera is on")).toBeNull();
  });

  it("does not start publishing", async () => {
    const harness = await deniedHarness();

    expect(harness.deps.createPublisher).not.toHaveBeenCalled();
  });

  it("lets the person try again without pairing a second time", async () => {
    const harness = await deniedHarness();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Camera is on")).toBeInTheDocument();
    expect(harness.deps.pair).toHaveBeenCalledTimes(1);
    expect(harness.deps.openCamera).toHaveBeenCalledTimes(2);
  });

  it("still tracks and sends the position, because GPS does not depend on the camera", async () => {
    const harness = await deniedHarness();

    harness.gpsFix(GOOD_FIX);

    expect(screen.getByRole("status", { name: "GPS: GPS LOCATED" })).toBeInTheDocument();
    expect(harness.deps.sendTelemetry).toHaveBeenCalledTimes(1);
  });

  it("explains any other camera failure with its reason", async () => {
    const harness = makeCaptureDeps();
    vi.mocked(harness.deps.openCamera).mockRejectedValueOnce(new DOMException("In use by another app", "NotReadableError"));
    renderCapture(harness);

    fireEvent.click(screen.getByRole("button", { name: "Join" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/camera could not start/i);
  });
});

describe("the live camera view", () => {
  it("shows the GPS panel with position, heading and accuracy from the phone's own fix", async () => {
    const harness = makeCaptureDeps();
    await joined(harness);
    harness.gpsFix({ latitude: 6.42812, longitude: 3.4201, accuracyM: 3.2, headingDeg: 142 });
    const panel = screen.getByRole("group", { name: "Phone position" });
    expect(panel).toHaveTextContent("6.42812, 3.42010");
    expect(panel).toHaveTextContent("142° SE");
    expect(panel).toHaveTextContent("±3 m");
  });

  it("shows dashes in the panel before there is a fix or a heading", async () => {
    const harness = makeCaptureDeps();
    await joined(harness);
    const panel = screen.getByRole("group", { name: "Phone position" });
    expect(panel).toHaveTextContent("Heading—");
    harness.gpsFix({ ...GOOD_FIX, headingDeg: null });
    expect(panel).toHaveTextContent("Heading—");
  });

  it("shows the real resolution being sent and never a battery level or internal jargon", async () => {
    await joined(makeCaptureDeps());
    expect(screen.getByText("Sending 1280 × 720")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/battery|X-Phone-Secret|fallback/i);
  });

  it("names the app and says what is private, in one short line", async () => {
    await joined(makeCaptureDeps());
    expect(screen.getByText("Mappa Camera")).toBeInTheDocument();
    expect(screen.getByText("Camera only, no audio. Video is not recorded.")).toBeInTheDocument();
  });

  it("ends the session with an accessible Stop button", async () => {
    await joined(makeCaptureDeps());
    expect(screen.getByRole("button", { name: "Stop" })).toBeInTheDocument();
  });
});

describe("GPS", () => {
  it("shows Acquiring until the first fix", async () => {
    await joined(makeCaptureDeps());

    expect(screen.getByRole("status", { name: "GPS: GPS ACQUIRING" })).toBeInTheDocument();
  });

  it("shows Located with the coordinates and accuracy", async () => {
    const harness = makeCaptureDeps();
    await joined(harness);

    harness.gpsFix(GOOD_FIX);

    expect(screen.getByRole("status", { name: "GPS: GPS LOCATED" })).toBeInTheDocument();
    expect(screen.getByText(/8\.49660, 4\.54210/)).toBeInTheDocument();
    expect(screen.getByText(/±8 m/)).toBeInTheDocument();
  });

  it("shows Low accuracy when the fix is worse than 50 m", async () => {
    const harness = makeCaptureDeps();
    await joined(harness);

    harness.gpsFix({ ...GOOD_FIX, accuracyM: 80 });

    expect(screen.getByRole("status", { name: "GPS: GPS LOW ACCURACY" })).toBeInTheDocument();
  });

  it("shows Unavailable, and the stream state is not affected", async () => {
    const harness = makeCaptureDeps();
    await joined(harness);
    harness.publisherStatus("live");

    harness.gpsUnavailable("Location permission was denied");

    expect(screen.getByRole("status", { name: "GPS: GPS UNAVAILABLE" })).toBeInTheDocument();
    expect(screen.getByText("Location permission was denied")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Stream: LIVE" })).toBeInTheDocument();
    expect(harness.deps.sendTelemetry).not.toHaveBeenCalled();
  });

  it("never shows invented coordinates before a real fix", async () => {
    await joined(makeCaptureDeps());

    expect(screen.queryByText(/\d\.\d{5}, \d\.\d{5}/)).toBeNull();
  });
});

describe("sending the position", () => {
  it("sends the first fix with the session's phone secret", async () => {
    const harness = makeCaptureDeps();
    await joined(harness);

    harness.gpsFix(GOOD_FIX);

    expect(harness.deps.sendTelemetry).toHaveBeenCalledWith(
      SESSION_ID,
      PHONE_SECRET,
      expect.objectContaining({ latitude: 8.4966, longitude: 4.5421, accuracyM: 8 }),
    );
  });

  it("holds back a fix at the same place inside 5 seconds, then sends after 5 seconds", async () => {
    const harness = makeCaptureDeps();
    await joined(harness);
    harness.gpsFix(GOOD_FIX);

    harness.advanceNow(1_000);
    harness.gpsFix(GOOD_FIX);
    expect(harness.deps.sendTelemetry).toHaveBeenCalledTimes(1);

    harness.advanceNow(4_000);
    harness.gpsFix(GOOD_FIX);
    expect(harness.deps.sendTelemetry).toHaveBeenCalledTimes(2);
  });

  it("sends sooner when the phone moved more than 10 metres", async () => {
    const harness = makeCaptureDeps();
    await joined(harness);
    harness.gpsFix(GOOD_FIX);

    harness.advanceNow(1_000);
    harness.gpsFix({ ...GOOD_FIX, latitude: GOOD_FIX.latitude + ABOUT_ELEVEN_METRES });

    expect(harness.deps.sendTelemetry).toHaveBeenCalledTimes(2);
  });

  it("keeps working when the laptop cannot be reached", async () => {
    const harness = makeCaptureDeps({
      sendTelemetry: vi.fn(async () => {
        throw new ApiError("network_error", "Could not reach the Mappa server.", 0);
      }),
    });
    await joined(harness);

    harness.gpsFix(GOOD_FIX);

    await waitFor(() => expect(harness.deps.sendTelemetry).toHaveBeenCalled());
    expect(screen.getByRole("status", { name: "GPS: GPS LOCATED" })).toBeInTheDocument();
  });
});

describe("pause and stop", () => {
  it("pauses and resumes the camera track and says so", async () => {
    const harness = makeCaptureDeps();
    await joined(harness);

    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(harness.camera.videoTrack.enabled).toBe(false);
    expect(screen.getByText("Camera is paused")).toBeInTheDocument();
    expect(screen.queryByText("Camera is on")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    expect(harness.camera.videoTrack.enabled).toBe(true);
    expect(screen.getByText("Camera is on")).toBeInTheDocument();
  });

  it("stops publishing, the camera and the GPS, and says it stopped", async () => {
    const harness = makeCaptureDeps();
    await joined(harness);

    fireEvent.click(screen.getByRole("button", { name: "Stop" }));

    expect(harness.publisher.stop).toHaveBeenCalled();
    expect(harness.camera.videoTrack.stop).toHaveBeenCalled();
    expect(harness.stopGps).toHaveBeenCalled();
    expect(screen.queryByText("Camera is on")).toBeNull();
    expect(screen.getByText("Session stopped")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Stream: STOPPED" })).toBeInTheDocument();
  });

  it("turns the camera and GPS off when the laptop ends the session", async () => {
    const harness = makeCaptureDeps();
    await joined(harness);
    harness.publisherStatus("live");

    // The laptop ended the session: the publisher receives "bye" and reports stopped.
    harness.publisherStatus("stopped");

    expect(harness.camera.videoTrack.stop).toHaveBeenCalled();
    expect(harness.stopGps).toHaveBeenCalled();
    expect(harness.releaseScreen).toHaveBeenCalled();
    expect(screen.queryByText("Camera is on")).toBeNull();
    expect(screen.getByText("Session stopped")).toBeInTheDocument();
  });

  it("releases everything when the page closes", async () => {
    const harness = makeCaptureDeps();
    const view = renderCapture(harness);
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    await screen.findByText("Camera is on");

    view.unmount();

    expect(harness.camera.videoTrack.stop).toHaveBeenCalled();
    expect(harness.stopGps).toHaveBeenCalled();
    expect(harness.publisher.stop).toHaveBeenCalled();
  });
});
