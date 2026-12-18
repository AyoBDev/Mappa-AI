import "maplibre-gl/dist/maplibre-gl.css";
import { AttributionControl, Map as MapLibreMap, Marker, NavigationControl, addProtocol } from "maplibre-gl";
import { Protocol } from "pmtiles";
import { useEffect, useRef, useState } from "react";
import { config } from "@/config";
import { cn } from "@/lib/cn";
import type { Observation } from "@/lib/schemas";
import { updateAccuracyRing } from "./accuracyRing";
import { buildPinElement, buildDeviceElement } from "./pins";
import { resolveStyle } from "./mapStyle";

/** Ilorin city centre, used until there are pins to fit. */
const DEFAULT_CENTER: [number, number] = [4.5421, 8.4966];
const DEFAULT_ZOOM = 13;
const FIT_PADDING_PX = 48;
const FIT_MAX_ZOOM = 16;
const PMTILES_PROTOCOL = "pmtiles";

export interface DevicePosition {
  latitude: number;
  longitude: number;
  /** Radius of the fix in metres, if the phone reported one. */
  accuracyM?: number | null;
}

interface MappaMapProps {
  observations: readonly Observation[];
  selectedId?: string | null;
  onPinClick: (id: string) => void;
  /** The capture phone's last position (used from Block D). */
  devicePosition?: DevicePosition | null;
  /** Called with the place the operator clicked. Used to pick a manual location. */
  onMapClick?: (place: { latitude: number; longitude: number }) => void;
  /** Shows that the next click chooses a place, with a prompt on the map. */
  pickingPlace?: boolean;
  className?: string;
}

const PICK_PLACE_PROMPT = "Click the map to choose where this was seen";

let protocolRegistered = false;
function registerPmtilesProtocol() {
  if (protocolRegistered) return;
  addProtocol(PMTILES_PROTOCOL, new Protocol().tile);
  protocolRegistered = true;
}

interface Located {
  observation: Observation;
  lngLat: [number, number];
}

function located(observations: readonly Observation[]): Located[] {
  return observations.flatMap((observation) =>
    observation.latitude === null || observation.longitude === null
      ? []
      : [{ observation, lngLat: [observation.longitude, observation.latitude] as [number, number] }],
  );
}

export function MappaMap({ observations, selectedId, onPinClick, devicePosition, onMapClick, pickingPlace = false, className }: MappaMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const onPinClickRef = useRef(onPinClick);
  onPinClickRef.current = onPinClick;
  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;
    let map: MapLibreMap;
    try {
      registerPmtilesProtocol();
      map = new MapLibreMap({
        container: containerRef.current,
        style: resolveStyle(config, window.location.origin),
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        attributionControl: false,
      });
    } catch {
      setFailed(true);
      return;
    }
    let loaded = false;
    // A tile that fails after the first load must not hide a map that still works.
    map.on("load", () => {
      loaded = true;
    });
    map.on("click", (event) => {
      const { lat, lng } = (event as { lngLat: { lat: number; lng: number } }).lngLat;
      onMapClickRef.current?.({ latitude: lat, longitude: lng });
    });
    map.on("error", () => {
      if (!loaded) setFailed(true);
    });
    map.addControl(new AttributionControl({ compact: false }), "bottom-right");
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;
    return () => {
      mapRef.current = null;
      map.remove();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || failed) return;
    const markers = located(observations).map(({ observation, lngLat }) =>
      new Marker({ element: buildPinElement(observation, observation.id === selectedId, (id) => onPinClickRef.current(id)) })
        .setLngLat(lngLat)
        .addTo(map),
    );
    return () => markers.forEach((marker) => marker.remove());
  }, [observations, selectedId, failed]);

  const fitKey = located(observations)
    .map(({ lngLat }) => lngLat.join(","))
    .join("|");
  useEffect(() => {
    const map = mapRef.current;
    const points = located(observations).map(({ lngLat }) => lngLat);
    if (!map || points.length === 0) return;
    const lngs = points.map(([lng]) => lng);
    const lats = points.map(([, lat]) => lat);
    map.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: FIT_PADDING_PX, maxZoom: FIT_MAX_ZOOM, duration: 0 },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, failed]);

  const devicePositionRef = useRef(devicePosition);
  devicePositionRef.current = devicePosition;
  const deviceRef = useRef<{ marker: Marker; element: HTMLElement } | null>(null);
  const hasDevice = Boolean(devicePosition);

  // One marker for the device's whole stay on the map; the effect below only moves it.
  useEffect(() => {
    const map = mapRef.current;
    const position = devicePositionRef.current;
    if (!map || failed || !hasDevice || !position) return;
    const element = buildDeviceElement();
    const marker = new Marker({ element }).setLngLat([position.longitude, position.latitude]).addTo(map);
    deviceRef.current = { marker, element };
    return () => {
      deviceRef.current = null;
      marker.remove();
    };
  }, [hasDevice, failed]);

  const deviceLatitude = devicePosition?.latitude;
  const deviceLongitude = devicePosition?.longitude;
  const deviceAccuracyM = devicePosition?.accuracyM;
  useEffect(() => {
    const map = mapRef.current;
    const device = deviceRef.current;
    if (!map || !device || deviceLatitude === undefined || deviceLongitude === undefined) return;
    device.marker.setLngLat([deviceLongitude, deviceLatitude]);
    const redrawRing = () => updateAccuracyRing(device.element, deviceAccuracyM, deviceLatitude, map.getZoom());
    redrawRing();
    map.on("zoom", redrawRing);
    return () => {
      map.off("zoom", redrawRing);
    };
  }, [hasDevice, failed, deviceLatitude, deviceLongitude, deviceAccuracyM]);

  return (
    <div
      data-picking-place={pickingPlace ? "true" : undefined}
      className={cn("relative overflow-hidden rounded-card bg-mist", pickingPlace && "cursor-crosshair", className)}
    >
      <div ref={containerRef} className="h-full w-full" />
      {pickingPlace && (
        <p className="type-caption absolute top-2 left-2 rounded-sm bg-navy px-3 py-1 font-bold text-lime">{PICK_PLACE_PROMPT}</p>
      )}
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center bg-mist p-4 text-center">
          <p className="type-card-title">Map unavailable</p>
        </div>
      )}
    </div>
  );
}
