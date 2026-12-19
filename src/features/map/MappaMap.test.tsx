import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObservationList } from "@/features/observations/ObservationList";
import { fakeMap } from "@/test/fakeMaplibre";
import { makeObservation } from "@/test/fixtures";
import { MappaMap } from "./MappaMap";

vi.mock("maplibre-gl", async () => (await import("@/test/fakeMaplibre")).fakeMaplibreModule());
vi.mock("pmtiles", () => ({ Protocol: class { tile = vi.fn(); } }));

const synthetic = makeObservation({ id: "D-001", label: "possible pothole" });
const real = makeObservation({ id: "O-1", label: "streetlight candidate", isSynthetic: false, locationSource: "gps", latitude: 8.5, longitude: 4.55 });
const noCoordinates = makeObservation({ id: "O-2", label: "no place", latitude: null, longitude: null, locationSource: "none" });

function fire(event: string, payload?: unknown) {
  act(() => fakeMap.emit(event, payload));
}

beforeEach(() => fakeMap.reset());

describe("MappaMap: failure", () => {
  it("shows Map unavailable when the map errors and the observation list still renders", () => {
    render(
      <>
        <MappaMap observations={[synthetic]} onPinClick={() => {}} />
        <ObservationList observations={[synthetic]} onSelect={() => {}} />
      </>,
    );
    expect(screen.queryByText("Map unavailable")).toBeNull();
    fire("error", { error: new Error("Failed to fetch style") });
    expect(screen.getByText("Map unavailable")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /possible pothole/ })).toBeInTheDocument();
  });

  it("shows Map unavailable when the map cannot be created at all", () => {
    fakeMap.constructorShouldThrow = true;
    render(<MappaMap observations={[synthetic]} onPinClick={() => {}} />);
    expect(screen.getByText("Map unavailable")).toBeInTheDocument();
  });

  it("keeps the map after a tile error once the map has loaded", () => {
    render(<MappaMap observations={[synthetic]} onPinClick={() => {}} />);
    fire("load");
    fire("error", { error: new Error("Tile 404") });
    expect(screen.queryByText("Map unavailable")).toBeNull();
  });
});

describe("MappaMap: pins", () => {
  it("puts one pin on the map per observation that has coordinates", () => {
    render(<MappaMap observations={[synthetic, real, noCoordinates]} onPinClick={() => {}} />);
    expect(fakeMap.markers.filter((marker) => !marker.removed)).toHaveLength(2);
    expect(fakeMap.markers[0].lngLat).toEqual([4.5427, 8.4974]);
  });

  it("tags and hatches synthetic pins but not real ones", () => {
    render(<MappaMap observations={[synthetic, real]} onPinClick={() => {}} />);
    const syntheticPin = screen.getByRole("button", { name: /possible pothole/ });
    const realPin = screen.getByRole("button", { name: /streetlight candidate/ });
    expect(syntheticPin).toHaveAttribute("data-synthetic", "true");
    expect(syntheticPin).toHaveTextContent("DEMO / SYNTHETIC");
    expect(syntheticPin.getAttribute("aria-label")).toContain("DEMO / SYNTHETIC");
    expect(realPin).not.toHaveAttribute("data-synthetic");
    expect(realPin).not.toHaveTextContent("DEMO / SYNTHETIC");
  });

  it("calls onPinClick with the observation id", () => {
    const onPinClick = vi.fn();
    render(<MappaMap observations={[synthetic, real]} onPinClick={onPinClick} />);
    fireEvent.click(screen.getByRole("button", { name: /streetlight candidate/ }));
    expect(onPinClick).toHaveBeenCalledWith("O-1");
  });

  it("marks the selected pin", () => {
    render(<MappaMap observations={[synthetic, real]} selectedId="O-1" onPinClick={() => {}} />);
    expect(screen.getByRole("button", { name: /streetlight candidate/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /possible pothole/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("replaces pins when the observations change", () => {
    const { rerender } = render(<MappaMap observations={[synthetic]} onPinClick={() => {}} />);
    rerender(<MappaMap observations={[real]} onPinClick={() => {}} />);
    expect(screen.queryByRole("button", { name: /possible pothole/ })).toBeNull();
    expect(screen.getByRole("button", { name: /streetlight candidate/ })).toBeInTheDocument();
  });

  it("fits the view to the pins", () => {
    render(<MappaMap observations={[synthetic, real]} onPinClick={() => {}} />);
    expect(fakeMap.maps[0].fitBoundsCalls.length).toBeGreaterThan(0);
  });
});

describe("MappaMap: setup", () => {
  it("registers the pmtiles protocol once, even for several maps", () => {
    const { unmount } = render(<MappaMap observations={[]} onPinClick={() => {}} />);
    unmount();
    render(<MappaMap observations={[]} onPinClick={() => {}} />);
    expect(fakeMap.protocols.filter((name) => name === "pmtiles")).toHaveLength(1);
  });

  it("keeps the OpenStreetMap attribution expanded and removes the map on unmount", () => {
    const { unmount } = render(<MappaMap observations={[]} onPinClick={() => {}} />);
    expect(fakeMap.maps[0].options.attributionControl).toBe(false);
    expect(fakeMap.maps[0].controls.some((control) => control.options?.compact === false)).toBe(true);
    unmount();
    expect(fakeMap.maps[0].removed).toBe(true);
  });

  it("draws an accuracy ring sized from the fix accuracy and the zoom", () => {
    render(<MappaMap observations={[]} devicePosition={{ latitude: 8.49, longitude: 4.54, accuracyM: 20 }} onPinClick={() => {}} />);

    const ring = screen.getByLabelText("Capture device position").querySelector<HTMLElement>("[data-accuracy-ring]");
    expect(ring).not.toBeNull();
    const widthAtStart = parseFloat(ring!.style.width);
    expect(widthAtStart).toBeGreaterThan(0);

    act(() => {
      fakeMap.maps[0].options.zoom = 14;
      fakeMap.emit("zoom");
    });
    expect(parseFloat(ring!.style.width)).toBeGreaterThan(widthAtStart);
  });

  it("draws no ring when the accuracy is unknown", () => {
    render(<MappaMap observations={[]} devicePosition={{ latitude: 8.49, longitude: 4.54, accuracyM: null }} onPinClick={() => {}} />);

    expect(screen.getByLabelText("Capture device position").querySelector("[data-accuracy-ring]")).toBeNull();
  });

  it("moves the existing marker instead of rebuilding it when the position changes", () => {
    const { rerender } = render(<MappaMap observations={[]} devicePosition={{ latitude: 8.49, longitude: 4.54, accuracyM: 5 }} onPinClick={() => {}} />);
    const markerCountAtStart = fakeMap.markers.length;

    rerender(<MappaMap observations={[]} devicePosition={{ latitude: 8.5, longitude: 4.55, accuracyM: 5 }} onPinClick={() => {}} />);

    expect(fakeMap.markers.length).toBe(markerCountAtStart);
    expect(fakeMap.markers.at(-1)?.lngLat).toEqual([4.55, 8.5]);
  });

  it("shows a device marker when devicePosition is given", () => {
    render(<MappaMap observations={[]} devicePosition={{ latitude: 8.49, longitude: 4.54 }} onPinClick={() => {}} />);
    expect(screen.getByLabelText("Capture device position")).toBeInTheDocument();
  });
});

describe("MappaMap: picking a place", () => {
  it("reports the clicked place as latitude and longitude when asked to", () => {
    const onMapClick = vi.fn();
    render(<MappaMap observations={[]} onPinClick={() => {}} onMapClick={onMapClick} />);

    fire("click", { lngLat: { lng: 4.55, lat: 8.5 } });

    expect(onMapClick).toHaveBeenCalledWith({ latitude: 8.5, longitude: 4.55 });
  });

  it("ignores map clicks when no one is picking a place", () => {
    render(<MappaMap observations={[]} onPinClick={() => {}} />);

    expect(() => fire("click", { lngLat: { lng: 4.55, lat: 8.5 } })).not.toThrow();
  });

  it("marks the map as being picked on while a place is wanted", () => {
    const { container } = render(<MappaMap observations={[]} onPinClick={() => {}} onMapClick={() => {}} pickingPlace />);

    expect(container.firstElementChild).toHaveAttribute("data-picking-place", "true");
    expect(screen.getByText("Click the map to choose where this was seen")).toBeInTheDocument();
  });
});
