import { useSearchParams } from "react-router-dom";
import { MappaMap } from "@/features/map/MappaMap";
import { ObservationDrawer } from "@/features/observations/ObservationDrawer";
import { ObservationsPanel } from "@/features/observations/ObservationsPanel";
import { usePageTitle } from "@/lib/usePageTitle";
import { useCommandContext } from "./useCommandContext";

/** The URL parameter that says which observation's drawer is open. Shared with the "Open in map" links. */
export const OBSERVATION_PARAM = "obs";
const COORDINATE_DECIMALS = 5;

/** Map & Review: every observation on the map and in a list, with the review drawer. */
export default function MapReview() {
  usePageTitle("Map & Review");
  const { phone, vision, domain, observations } = useCommandContext();
  const [params, setParams] = useSearchParams();
  const selectedId = params.get(OBSERVATION_PARAM);

  function select(id: string | null) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (id) next.set(OBSERVATION_PARAM, id);
        else next.delete(OBSERVATION_PARAM);
        return next;
      },
      { replace: true },
    );
  }

  const lastPoint = phone.phase === "connected" ? phone.status?.lastTelemetry : null;
  const devicePosition = lastPoint ? { latitude: lastPoint.latitude, longitude: lastPoint.longitude, accuracyM: lastPoint.accuracyM } : null;

  const selected = observations.observations.find((observation) => observation.id === selectedId) ?? null;
  const hasPosition = selected && selected.latitude !== null && selected.longitude !== null;
  const mapMode = vision.health?.mapMode;

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)_24rem]">
      {observations.error ? (
        <p role="alert" className="type-body rounded-sm bg-navy p-3 font-bold text-paper">
          {observations.error.message}
        </p>
      ) : (
        <ObservationsPanel observations={observations.observations} selectedId={selectedId} onSelect={select} className="max-h-[calc(100dvh-10rem)]" />
      )}
      <section className="flex flex-col gap-4 rounded-card border border-line bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="type-card-title">Evidence map</h2>
            {mapMode && <p className="type-caption text-slate">Map mode: {mapMode}</p>}
          </div>
          {hasPosition && (
            <span className="type-mono rounded-pill bg-mist px-3 py-1">
              {selected.latitude?.toFixed(COORDINATE_DECIMALS)}, {selected.longitude?.toFixed(COORDINATE_DECIMALS)}
            </span>
          )}
        </div>
        <MappaMap observations={observations.observations} selectedId={selectedId} onPinClick={select} devicePosition={devicePosition} className="h-[32rem]" />
      </section>
      {selectedId ? (
        <ObservationDrawer
          inline
          observationId={selectedId}
          domain={domain}
          lensesHref={`/command/lenses?${OBSERVATION_PARAM}=${encodeURIComponent(selectedId)}`}
          onClose={() => select(null)}
          onChanged={observations.refresh}
        />
      ) : (
        <p className="type-body rounded-card border border-line bg-white p-6 text-slate">Select an observation on the map or in the list to review it.</p>
      )}
    </div>
  );
}
