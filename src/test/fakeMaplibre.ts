import { vi } from "vitest";

/**
 * A fake `maplibre-gl` module for tests. Use inside a vi.mock factory:
 *   vi.mock("maplibre-gl", async () => (await import("@/test/fakeMaplibre")).fakeMaplibreModule());
 * Tests drive it through `fakeMap`.
 */
type Handler = (event?: unknown) => void;

interface FakeMapState {
  options: Record<string, unknown>;
  container: HTMLElement;
  handlers: Record<string, Handler[]>;
  controls: Array<{ options?: Record<string, unknown> }>;
  removed: boolean;
  fitBoundsCalls: unknown[][];
}

interface FakeMarkerState {
  element: HTMLElement;
  lngLat: [number, number] | null;
  removed: boolean;
}

export const fakeMap = {
  maps: [] as FakeMapState[],
  markers: [] as FakeMarkerState[],
  protocols: [] as string[],
  constructorShouldThrow: false,
  reset() {
    this.maps.length = 0;
    this.markers.length = 0;
    this.constructorShouldThrow = false;
  },
  /** Run every handler the component registered for an event. */
  emit(event: string, payload?: unknown) {
    for (const handler of this.maps[0].handlers[event] ?? []) handler(payload);
  },
};

class FakeMap {
  state: FakeMapState;
  constructor(options: { container: HTMLElement } & Record<string, unknown>) {
    if (fakeMap.constructorShouldThrow) throw new Error("WebGL is not supported");
    this.state = { options, container: options.container, handlers: {}, controls: [], removed: false, fitBoundsCalls: [] };
    fakeMap.maps.push(this.state);
  }
  on(event: string, handler: Handler) {
    (this.state.handlers[event] ??= []).push(handler);
    return this;
  }
  addControl(control: { options?: Record<string, unknown> }) {
    this.state.controls.push(control);
  }
  fitBounds(...args: unknown[]) {
    this.state.fitBoundsCalls.push(args);
  }
  off(event: string, handler: Handler) {
    this.state.handlers[event] = (this.state.handlers[event] ?? []).filter((existing) => existing !== handler);
    return this;
  }
  getZoom() {
    return (this.state.options.zoom as number | undefined) ?? 13;
  }
  isStyleLoaded() {
    return true;
  }
  remove() {
    this.state.removed = true;
  }
}

class FakeMarker {
  state: FakeMarkerState;
  constructor(options: { element: HTMLElement }) {
    this.state = { element: options.element, lngLat: null, removed: false };
    fakeMap.markers.push(this.state);
  }
  setLngLat(lngLat: [number, number]) {
    this.state.lngLat = lngLat;
    return this;
  }
  addTo(map: FakeMap) {
    map.state.container.appendChild(this.state.element);
    return this;
  }
  remove() {
    this.state.removed = true;
    this.state.element.remove();
  }
}

class FakeControl {
  constructor(public options?: Record<string, unknown>) {}
}

export function fakeMaplibreModule() {
  const addProtocol = vi.fn((name: string) => fakeMap.protocols.push(name));
  const api = { Map: FakeMap, Marker: FakeMarker, NavigationControl: FakeControl, AttributionControl: FakeControl, addProtocol };
  return { default: api, ...api };
}
