import { useSearchParams } from "react-router-dom";
import { MappaMap } from "@/features/map/MappaMap";
import { ObservationDrawer } from "@/features/observations/ObservationDrawer";
import { ObservationList } from "@/features/observations/ObservationList";
import { usePageTitle } from "@/lib/usePageTitle";
import { useCommandContext } from "./useCommandContext";

/** The URL parameter that says which observation's drawer is open. Shared with the "Open in map" links. */
export const OBSERVATION_PARAM = "obs";

/** Map & Review: every observation on the map and in a list, with the review drawer. */
export default function MapReview() {
  usePageTitle("Map & Review");
  const { phone, domain, observations } = useCommandContext();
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

  return (
    <div className="grid h-full min-h-[28rem] grid-cols-1 gap-6 lg:grid-cols-[1fr_22rem]">
      <MappaMap observations={observations.observations} selectedId={selectedId} onPinClick={select} devicePosition={devicePosition} className="h-full min-h-[28rem]" />
      <div className="flex min-h-0 flex-col gap-2">
        {observations.error ? (
          <p role="alert" className="type-body rounded-sm bg-navy p-3 font-bold text-paper">
            {observations.error.message}
          </p>
        ) : (
          <ObservationList observations={observations.observations} selectedId={selectedId} onSelect={select} className="min-h-0 flex-1" />
        )}
      </div>
      {selectedId && <ObservationDrawer observationId={selectedId} domain={domain} onClose={() => select(null)} onChanged={observations.refresh} />}
    </div>
  );
}
