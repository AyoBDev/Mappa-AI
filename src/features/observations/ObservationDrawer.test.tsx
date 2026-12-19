import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makeDetail, makeReviewAction } from "@/test/fixtures";
import { makeFakeDataSource, renderWithSource } from "@/test/render";
import { ObservationDrawer } from "./ObservationDrawer";

const INFERENCE = {
  inferenceId: "I-1",
  modelProvider: "huggingface",
  modelName: "grounding-dino-tiny",
  modelVersion: "1.0",
  computeDevice: "mps",
  promptSetId: "government",
  promptSetVersion: "1.1.0",
  inferenceMs: 1180,
  status: "completed",
};
const DETECTION = { detectionId: "X-1", label: "possible pothole", classKey: "road_surface_damage_candidate", score: 0.42, bbox: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 } };

const liveDetail = makeDetail({
  id: "O-9",
  isSynthetic: false,
  sourceType: "live_phone",
  locationSource: "gps",
  locationAccuracyM: 12,
  classKey: "streetlight_candidate",
  originalClassKey: "road_surface_damage_candidate",
  operatorNote: "Near the market",
  inference: INFERENCE,
  detection: DETECTION,
});

function setup(detail = liveDetail, extra: Parameters<typeof makeFakeDataSource>[0] = {}) {
  const onChanged = vi.fn();
  const onClose = vi.fn();
  const source = makeFakeDataSource({ getObservation: async () => detail, ...extra });
  renderWithSource(<ObservationDrawer observationId={detail.id} domain="government" onClose={onClose} onChanged={onChanged} />, source);
  return { source, onChanged, onClose };
}

describe("ObservationDrawer metadata", () => {
  it("shows source, time, coordinates with accuracy and location source, class and note", async () => {
    setup();
    expect(await screen.findByText("O-9")).toBeInTheDocument();
    expect(screen.getByText("live_phone")).toBeInTheDocument();
    expect(screen.getByText(/18 Dec/)).toBeInTheDocument();
    expect(screen.getByText(/8\.49740, 4\.54270 · ±12 m · gps/)).toBeInTheDocument();
    expect(screen.getByText("Near the market")).toBeInTheDocument();
    expect(screen.getByText("Original class")).toBeInTheDocument();
    expect(screen.getByText("road_surface_damage_candidate")).toBeInTheDocument();
    expect(screen.getByText("streetlight_candidate")).toBeInTheDocument();
  });

  it("shows model name, device, inference time and model score for an AI result", async () => {
    setup();
    expect(await screen.findByText(/grounding-dino-tiny/)).toHaveTextContent("mps");
    expect(screen.getByText(/1180 ms/)).toBeInTheDocument();
    expect(screen.getByText("Model score")).toBeInTheDocument();
    expect(screen.getByText("0.42")).toBeInTheDocument();
    expect(screen.queryByText(/confidence|probability/i)).toBeNull();
  });

  it("draws the stored detection box over the evidence", async () => {
    setup();
    expect(await screen.findByTestId("detection-box")).toBeInTheDocument();
  });

  it("tags synthetic records DEMO / SYNTHETIC and manual locations MANUAL LOCATION, with no model line", async () => {
    setup(makeDetail());
    await screen.findByText("D-001");
    expect(screen.getByText("DEMO / SYNTHETIC")).toBeInTheDocument();
    expect(screen.getByText("MANUAL LOCATION")).toBeInTheDocument();
    expect(screen.getByText(/Coordinates are synthetic/)).toBeInTheDocument();
    expect(screen.queryByText("Model score")).toBeNull();
  });

  it("says when a record has no coordinates", async () => {
    setup(makeDetail({ latitude: null, longitude: null, locationSource: "none" }));
    expect(await screen.findByText("No location recorded")).toBeInTheDocument();
  });

  it("shows an error when the observation cannot be loaded", async () => {
    setup(liveDetail, {
      getObservation: async () => {
        throw new Error("No such observation.");
      },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("No such observation.");
  });

  it("closes from the close button", async () => {
    const { onClose } = setup();
    await screen.findByText("O-9");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe("ObservationDrawer review and lens", () => {
  it("shows review history and the lens for the active domain", async () => {
    setup(makeDetail({ reviewHistory: [makeReviewAction({ note: "checked" })] }));
    expect(await screen.findByText("Confirmed")).toBeInTheDocument();
    expect(await screen.findByText("Government relevance text.")).toBeInTheDocument();
  });

  it("reviewing reloads the record and tells the parent so the list can refresh", async () => {
    const getObservation = vi.fn(async () => makeDetail());
    const { source, onChanged } = setup(makeDetail(), { getObservation });
    await screen.findByText("D-001");
    fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(source.review).toHaveBeenCalledWith("D-001", { action: "confirm" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    await waitFor(() => expect(getObservation.mock.calls.length).toBeGreaterThan(1));
  });

  it("the correct picker uses the active pack's prompts", async () => {
    setup(makeDetail());
    fireEvent.click(await screen.findByRole("button", { name: "Correct" }));
    const picker = await screen.findByLabelText("Correct class");
    await waitFor(() => expect(within(picker).getAllByRole("option").length).toBeGreaterThan(1));
    expect(within(picker).getByRole("option", { name: "possible pothole" })).toBeInTheDocument();
  });
});
