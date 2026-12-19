import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import type { CaptureTarget } from "@/features/observations/captureObservation";
import { setupLiveCommand, type LiveCommandOptions } from "@/test/commandHarness";
import { fakeMap } from "@/test/fakeMaplibre";
import { makeObservation } from "@/test/fixtures";
import { makeFakeDataSource } from "@/test/render";

vi.mock("maplibre-gl", async () => (await import("@/test/fakeMaplibre")).fakeMaplibreModule());
vi.mock("pmtiles", () => ({ Protocol: class { tile = vi.fn(); } }));

/*
 * Saving an observation from the live view. Block U replaced the capture dialog and the AI view's
 * Capture button with the inline Save observation card; every behaviour of the old tests that still
 * applies is kept here, written against the new screen (see PROGRESS.md).
 */

function setup(options: LiveCommandOptions = {}) {
  const dataSource = makeFakeDataSource({ listObservations: async () => [makeObservation()] });
  const page = setupLiveCommand({ ...options, dataSource });
  const selectPothole = () => fireEvent.click(screen.getByRole("button", { name: /pothole, model score 0.42/ }));
  const save = async () => {
    fireEvent.click(screen.getByRole("button", { name: "Save observation" }));
    await page.pass(0);
  };
  return { ...page, dataSource, selectPothole, save };
}

beforeEach(() => fakeMap.reset());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Command capture", () => {
  it("keeps Save observation off until a frame has been analysed", async () => {
    const page = setup();
    await page.pass(0);
    expect(screen.getByRole("button", { name: "Save observation" })).toBeDisabled();
    await page.goLive();
    expect(screen.getByRole("button", { name: "Save observation" })).toBeEnabled();
  });

  it("saves the selected detection with the analysed frame, then refreshes the list and offers the drawer", async () => {
    const page = setup({ withGps: true });
    await page.goLive();
    page.selectPothole();
    await page.save();

    const [target, context] = page.captureDep.mock.calls[0] as unknown as [CaptureTarget, Record<string, unknown>];
    expect(target.blob).toBe(page.analysedBlob);
    expect(target.detectionId).toBe("det-1");
    expect(target.inferenceId).toBe("inf-1");
    expect(target.frameTimestamp).toBe("2026-12-18T10:00:00.000Z");
    expect(context).toMatchObject({ captureSessionId: "s-1" });
    expect(context.manualLocation).toBeUndefined();
    expect(page.dataSource.listObservations).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("status", { name: "Save result" })).toHaveTextContent("Saved obs-new · Needs review");
    expect(screen.getByRole("link", { name: "Open in map" })).toHaveAttribute("href", "/command/map?obs=obs-new");
  });

  it("opens that observation's drawer on the map when Open in map is followed", async () => {
    const page = setup({ withGps: true });
    await page.goLive();
    await page.save();
    fireEvent.click(screen.getByRole("link", { name: "Open in map" }));
    await page.pass(0);
    expect(page.dataSource.getObservation).toHaveBeenCalledWith("obs-new");
    expect(screen.getByRole("complementary", { name: "Observation details" })).toBeInTheDocument();
  });

  it("saves the whole frame when that is chosen", async () => {
    const page = setup({ withGps: true });
    await page.goLive();
    const strip = screen.getByRole("list", { name: "Detections on the analysed frame" });
    fireEvent.click(within(strip).getByRole("button", { name: /^Whole frame/ }));
    await page.save();
    expect((page.captureDep.mock.calls[0][0] as CaptureTarget).detectionId).toBeNull();
  });

  it("saves from a timeline row, with the frame that row came from", async () => {
    const page = setup({ withGps: true });
    await page.goLive();
    const timeline = within(screen.getByRole("region", { name: "Event timeline" }));
    fireEvent.click(timeline.getByRole("button", { name: "Capture" }));
    expect(screen.getByText("pothole · 0.42", { selector: "header span" })).toBeInTheDocument();
    await page.save();

    const target = page.captureDep.mock.calls[0][0] as CaptureTarget;
    expect(target.detectionId).toBe("det-1");
    expect(target.blob).toBe(page.analysedBlob);
  });

  it("without recent GPS, a typed place is sent and labelled MANUAL LOCATION", async () => {
    const page = setup({ withGps: false });
    await page.goLive();
    page.selectPothole();
    fireEvent.change(screen.getByLabelText(/Manual lat/), { target: { value: "8.5" } });
    fireEvent.change(screen.getByLabelText(/Manual lon/), { target: { value: "4.55" } });
    expect(screen.getByText("MANUAL LOCATION")).toBeInTheDocument();
    await page.save();
    expect(page.captureDep.mock.calls[0][1]).toMatchObject({ manualLocation: { latitude: 8.5, longitude: 4.55 } });
  });

  it("can save without any location", async () => {
    const page = setup({ withGps: false });
    await page.goLive();
    page.selectPothole();
    await page.save();
    expect((page.captureDep.mock.calls[0][1] as Record<string, unknown>).manualLocation).toBeUndefined();
  });

  it("on failure says Not saved with the reason, with no list refresh and no Open in map", async () => {
    const page = setup({
      withGps: true,
      capture: async () => {
        throw new ApiError("network_error", "Could not reach the Mappa server.", 0);
      },
    });
    await page.goLive();
    page.selectPothole();
    await page.save();

    expect(screen.getByRole("alert")).toHaveTextContent("Not saved: Could not reach the Mappa server.");
    expect(page.dataSource.listObservations).toHaveBeenCalledTimes(1);
    expect(page.dataSource.getObservation).not.toHaveBeenCalled();
    expect(screen.queryByRole("link", { name: "Open in map" })).toBeNull();
    // The held frame stays so the operator can try again on the same evidence.
    expect(screen.getByText(/Holding this frame/)).toBeInTheDocument();
  });
});
