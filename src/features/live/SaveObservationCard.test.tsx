import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { SaveObservationCard } from "./SaveObservationCard";

type Props = React.ComponentProps<typeof SaveObservationCard>;

function setup(props: Partial<Props> = {}) {
  const onSave = vi.fn();
  const card = (overrides: Partial<Props>) => (
    <MemoryRouter>
      <SaveObservationCard
        badgeText="possible pothole · 0.43"
        frameTimestamp="2026-12-18T10:00:12.000Z"
        hasRecentGps={true}
        disabledReason={null}
        saving={false}
        outcome={null}
        onSave={onSave}
        {...props}
        {...overrides}
      />
    </MemoryRouter>
  );
  const view = render(card({}));
  // The same tree is re-rendered in place, so what was typed is kept (as in the app).
  const rerender = (next: Partial<Props>) => view.rerender(card(next));
  return { onSave, rerender };
}

describe("SaveObservationCard badge and form", () => {
  it("shows what would be saved: the selected detection, or the whole frame", () => {
    const { rerender } = setup();
    expect(screen.getByText("possible pothole · 0.43")).toBeInTheDocument();
    rerender({ badgeText: "Whole frame" });
    expect(screen.getByText("Whole frame")).toBeInTheDocument();
  });

  it("starts with an empty field note, a helpful placeholder and no sample text", () => {
    setup();
    const note = screen.getByRole("textbox", { name: /Field note/ });
    expect(note).toHaveValue("");
    expect(note).toHaveAttribute("placeholder", "What did you see?");
  });

  it("shows the analysed frame's own timestamp", () => {
    setup();
    expect(screen.getByText("10:00:12 UTC")).toBeInTheDocument();
  });

  it("sends the note with the save", () => {
    const { onSave } = setup();
    fireEvent.change(screen.getByRole("textbox", { name: /Field note/ }), { target: { value: "Water in the hole" } });
    fireEvent.click(screen.getByRole("button", { name: "Save observation" }));
    expect(onSave).toHaveBeenCalledWith({ note: "Water in the hole", manualLocation: undefined });
  });

  it("leaves the note out when it is blank", () => {
    const { onSave } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Save observation" }));
    expect(onSave).toHaveBeenCalledWith({ note: undefined, manualLocation: undefined });
  });
});

describe("SaveObservationCard manual location", () => {
  it("is hidden while the phone has a recent GPS fix", () => {
    setup({ hasRecentGps: true });
    expect(screen.queryByLabelText(/Manual lat/)).toBeNull();
    expect(screen.queryByLabelText(/Manual lon/)).toBeNull();
  });

  it("appears, empty, when there is no recent GPS fix", () => {
    setup({ hasRecentGps: false });
    expect(screen.getByLabelText(/Manual lat/)).toHaveValue("");
    expect(screen.getByLabelText(/Manual lon/)).toHaveValue("");
  });

  it("sends a typed place as the manual location", () => {
    const { onSave } = setup({ hasRecentGps: false });
    fireEvent.change(screen.getByLabelText(/Manual lat/), { target: { value: "8.4966" } });
    fireEvent.change(screen.getByLabelText(/Manual lon/), { target: { value: "4.5421" } });
    fireEvent.click(screen.getByRole("button", { name: "Save observation" }));
    expect(onSave).toHaveBeenCalledWith({ note: undefined, manualLocation: { latitude: 8.4966, longitude: 4.5421 } });
  });

  it("does not save, and says why, when only one coordinate is typed", () => {
    const { onSave } = setup({ hasRecentGps: false });
    fireEvent.change(screen.getByLabelText(/Manual lat/), { target: { value: "8.4966" } });
    fireEvent.click(screen.getByRole("button", { name: "Save observation" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Enter both latitude and longitude, or leave both empty.");
  });
});

describe("SaveObservationCard states", () => {
  it("is disabled, with the reason shown, when there is nothing to save", () => {
    const { onSave } = setup({ disabledReason: "Nothing has been analysed yet." });
    const button = screen.getByRole("button", { name: "Save observation" });
    expect(button).toBeDisabled();
    expect(screen.getByText("Nothing has been analysed yet.")).toBeInTheDocument();
    fireEvent.click(button);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("is disabled while saving, so a second click cannot save twice", () => {
    setup({ saving: true });
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
  });

  it("shows a success banner with the id, that it needs review, and a link to the map drawer", () => {
    setup({ outcome: { kind: "saved", observationId: "obs-77" } });
    const banner = screen.getByRole("status", { name: "Save result" });
    expect(banner).toHaveTextContent("Saved obs-77 · Needs review");
    expect(screen.getByRole("link", { name: "Open in map" })).toHaveAttribute("href", "/command/map?obs=obs-77");
  });

  it("shortens a long id for the banner but links the full one", () => {
    const id = "0a1b2c3d-4e5f-6789-abcd-ef0123456789";
    setup({ outcome: { kind: "saved", observationId: id } });
    expect(screen.getByRole("status", { name: "Save result" })).toHaveTextContent("Saved 0a1b2c3d · Needs review");
    expect(screen.getByRole("link", { name: "Open in map" })).toHaveAttribute("href", `/command/map?obs=${id}`);
  });

  it("shows the server's reason on failure and keeps what was typed", () => {
    const { rerender } = setup({ hasRecentGps: false });
    fireEvent.change(screen.getByRole("textbox", { name: /Field note/ }), { target: { value: "Keep me" } });
    fireEvent.change(screen.getByLabelText(/Manual lat/), { target: { value: "8.5" } });
    fireEvent.change(screen.getByLabelText(/Manual lon/), { target: { value: "4.5" } });

    rerender({ hasRecentGps: false, outcome: { kind: "failed", message: "Not saved: the inference does not belong to this session." } });

    expect(screen.getByRole("alert")).toHaveTextContent("Not saved: the inference does not belong to this session.");
    expect(screen.getByRole("textbox", { name: /Field note/ })).toHaveValue("Keep me");
    expect(screen.getByLabelText(/Manual lat/)).toHaveValue("8.5");
    expect(screen.getByLabelText(/Manual lon/)).toHaveValue("4.5");
    expect(screen.queryByRole("link", { name: "Open in map" })).toBeNull();
  });
});
