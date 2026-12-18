import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CaptureDialog } from "./CaptureDialog";

const TARGET_LABEL = "possible pothole";

function setup(overrides: Partial<React.ComponentProps<typeof CaptureDialog>> = {}) {
  const props: React.ComponentProps<typeof CaptureDialog> = {
    targetLabel: TARGET_LABEL,
    hasRecentGps: true,
    manualLocation: null,
    saving: false,
    error: null,
    onPickOnMap: vi.fn(),
    onSave: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  };
  render(<CaptureDialog {...props} />);
  return props;
}

describe("CaptureDialog", () => {
  it("names what is being saved and says it will need review", () => {
    setup();

    const dialog = screen.getByRole("dialog", { name: "Capture observation" });
    expect(dialog).toHaveTextContent(TARGET_LABEL);
    expect(dialog).toHaveTextContent("needs review");
  });

  it("with recent GPS, saves with the phone's position and offers no map picking", () => {
    const props = setup({ hasRecentGps: true });

    expect(screen.getByText(/phone GPS/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pick location on map" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Save without location" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save observation" }));
    expect(props.onSave).toHaveBeenCalledTimes(1);
  });

  it("without recent GPS, offers to pick a location on the map or to save without one", () => {
    const props = setup({ hasRecentGps: false });

    expect(screen.getByText("No recent GPS from the phone.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pick location on map" }));
    expect(props.onPickOnMap).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Save without location" }));
    expect(props.onSave).toHaveBeenCalledTimes(1);
  });

  it("shows MANUAL LOCATION and the picked place once the operator has picked one", () => {
    const props = setup({ hasRecentGps: false, manualLocation: { latitude: 8.4966, longitude: 4.5421 } });

    expect(screen.getByText("MANUAL LOCATION")).toBeInTheDocument();
    expect(screen.getByText(/8\.4966/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save without location" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save with manual location" }));
    expect(props.onSave).toHaveBeenCalledTimes(1);
  });

  it("lets the operator pick the manual location again", () => {
    const props = setup({ hasRecentGps: false, manualLocation: { latitude: 8.5, longitude: 4.55 } });

    fireEvent.click(screen.getByRole("button", { name: "Pick again" }));

    expect(props.onPickOnMap).toHaveBeenCalledTimes(1);
  });

  it("does not show a manual location when the phone has recent GPS", () => {
    setup({ hasRecentGps: true, manualLocation: { latitude: 8.5, longitude: 4.55 } });

    expect(screen.queryByText("MANUAL LOCATION")).toBeNull();
  });

  it("disables saving while a save is running", () => {
    setup({ hasRecentGps: true, saving: true });

    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
  });

  it("shows why a save failed", () => {
    setup({ error: "Not saved: Could not reach the Mappa server." });

    expect(screen.getByRole("alert")).toHaveTextContent("Not saved: Could not reach the Mappa server.");
  });

  it("cancels", () => {
    const props = setup();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(props.onCancel).toHaveBeenCalledTimes(1);
  });
});
