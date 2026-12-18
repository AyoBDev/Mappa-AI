import { Button } from "@/components/ui";
import type { DomainName } from "@/lib/schemas";
import { ObservationDetailBody } from "./ObservationDetailBody";

interface ObservationDrawerProps {
  observationId: string;
  domain: DomainName;
  onClose: () => void;
  /** Called after a review so the list and the map can refresh. */
  onChanged: () => void;
}

/** Right-hand drawer: opens on a pin or list click. */
export function ObservationDrawer({ observationId, domain, onClose, onChanged }: ObservationDrawerProps) {
  return (
    <aside
      aria-label="Observation details"
      className="fixed inset-y-0 right-0 z-20 flex w-[min(30rem,100vw)] flex-col gap-4 overflow-y-auto bg-white p-6 shadow-sticker"
    >
      <div className="flex items-center justify-between">
        <p className="type-card-title">Observation</p>
        <Button size="sm" variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
      <ObservationDetailBody observationId={observationId} domain={domain} onChanged={onChanged} />
    </aside>
  );
}
