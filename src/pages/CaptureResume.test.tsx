import { fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { GOOD_FIX, LINK_TOKEN, PHONE_SECRET, SESSION_ID, makeCaptureDeps } from "@/test/fakeCapture";
import Capture from "./Capture";

const EXPIRED_MESSAGE = "This link has expired. Ask for a new code.";
const ENDED_MESSAGE = "Session ended. Ask for a new code.";
const STORED_SESSION = { sessionId: SESSION_ID, phoneSecret: PHONE_SECRET };

type Harness = ReturnType<typeof makeCaptureDeps>;

function renderCapture(harness: Harness, token = LINK_TOKEN) {
  return render(
    <MemoryRouter initialEntries={[`/capture/${token}`]}>
      <Routes>
        <Route path="/capture/:token" element={<Capture deps={harness.deps} />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("reloading the capture page after pairing", () => {
  it("remembers the session after a successful join", async () => {
    const harness = makeCaptureDeps();
    renderCapture(harness);

    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    await screen.findByText("Camera is on");

    expect(harness.resumeStore.load(LINK_TOKEN)).toEqual(STORED_SESSION);
  });

  it("resumes without pairing when a stored session exists for this link", async () => {
    const harness = makeCaptureDeps({}, STORED_SESSION);

    renderCapture(harness);

    expect(await screen.findByText("Camera is on")).toBeInTheDocument();
    expect(harness.deps.pair).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Join" })).toBeNull();
    expect(harness.deps.createPublisher).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: SESSION_ID, phoneSecret: PHONE_SECRET }),
    );
    expect(harness.publisher.start).toHaveBeenCalled();
  });

  it("sends the position with the stored secret after resuming", async () => {
    const harness = makeCaptureDeps({}, STORED_SESSION);
    renderCapture(harness);
    await screen.findByText("Camera is on");

    harness.gpsFix(GOOD_FIX);

    expect(harness.deps.sendTelemetry).toHaveBeenCalledWith(SESSION_ID, PHONE_SECRET, expect.anything());
  });

  it("does not resume a session that was stored for a different link", async () => {
    const harness = makeCaptureDeps({}, STORED_SESSION);

    renderCapture(harness, "another-token");

    expect(screen.getByRole("button", { name: "Join" })).toBeInTheDocument();
    expect(harness.deps.openCamera).not.toHaveBeenCalled();
  });

  it("clears the stored session and says it ended when the secret is rejected with 403", async () => {
    const harness = makeCaptureDeps(
      {
        sendTelemetry: vi.fn(async () => {
          throw new ApiError("forbidden", "This phone is not allowed to send to this session.", 403);
        }),
      },
      STORED_SESSION,
    );
    renderCapture(harness);
    await screen.findByText("Camera is on");

    harness.gpsFix(GOOD_FIX);

    expect(await screen.findByText(ENDED_MESSAGE)).toBeInTheDocument();
    expect(harness.resumeStore.load(LINK_TOKEN)).toBeNull();
    expect(screen.queryByText("Camera is on")).toBeNull();
    expect(harness.publisher.stop).toHaveBeenCalled();
    expect(harness.camera.videoTrack.stop).toHaveBeenCalled();
    expect(harness.deps.pair).not.toHaveBeenCalled();
  });

  it("forgets the stored session when the person stops", async () => {
    const harness = makeCaptureDeps({}, STORED_SESSION);
    renderCapture(harness);
    await screen.findByText("Camera is on");

    fireEvent.click(screen.getByRole("button", { name: "Stop" }));

    expect(harness.resumeStore.load(LINK_TOKEN)).toBeNull();
  });

  it("forgets the stored session when the laptop ends the session", async () => {
    const harness = makeCaptureDeps({}, STORED_SESSION);
    renderCapture(harness);
    await screen.findByText("Camera is on");

    harness.publisherStatus("stopped");

    expect(harness.resumeStore.load(LINK_TOKEN)).toBeNull();
  });

  it("keeps the session when the page is just closed, so a reload can resume", async () => {
    const harness = makeCaptureDeps({}, STORED_SESSION);
    const view = renderCapture(harness);
    await screen.findByText("Camera is on");

    view.unmount();

    expect(harness.resumeStore.load(LINK_TOKEN)).toEqual(STORED_SESSION);
  });

  it("publishes once when React mounts the page twice, as it does in development", async () => {
    const harness = makeCaptureDeps({}, STORED_SESSION);

    render(
      <StrictMode>
        <MemoryRouter initialEntries={[`/capture/${LINK_TOKEN}`]}>
          <Routes>
            <Route path="/capture/:token" element={<Capture deps={harness.deps} />} />
          </Routes>
        </MemoryRouter>
      </StrictMode>,
    );
    await screen.findByText("Camera is on");

    expect(harness.deps.createPublisher).toHaveBeenCalledTimes(1);
  });
});

describe("a link with no stored session", () => {
  it("still shows the expired message when the one-use link is refused with 410", async () => {
    const harness = makeCaptureDeps({
      pair: vi.fn(async () => {
        throw new ApiError("pairing_expired", EXPIRED_MESSAGE, 410);
      }),
    });
    renderCapture(harness);

    fireEvent.click(screen.getByRole("button", { name: "Join" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(EXPIRED_MESSAGE);
    expect(harness.resumeStore.load(LINK_TOKEN)).toBeNull();
    expect(harness.deps.openCamera).not.toHaveBeenCalled();
  });
});
