import { Button } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { DomainName } from "@/lib/schemas";
import { ObservationDetailBody } from "./ObservationDetailBody";

interface ObservationDrawerProps {
  observationId: string;
  domain: DomainName;
  onClose: () => void;
  /** Called after a review so the list and the map can refresh. */
  onChanged: () => void;
  /** Sits in the page layout as a panel instead of floating over it. */
  inline?: boolean;
  lensesHref?: string;
}

/** Right-hand drawer: opens on a pin or list click. */
export function ObservationDrawer({ observationId, domain, onClose, onChanged, inline = false, lensesHref }: ObservationDrawerProps) {
  return (
    <aside
      aria-label="Observation details"
      className={cn(
        "flex flex-col gap-4 overflow-y-auto bg-white p-6",
        inline ? "rounded-card border border-line" : "fixed inset-y-0 right-0 z-20 w-[min(30rem,100vw)] shadow-sticker",
      )}
    >
      <div className="flex items-center justify-between">
        <p className="type-card-title">Observation</p>
        <Button size="sm" variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
      <ObservationDetailBody observationId={observationId} domain={domain} lensesHref={lensesHref} onChanged={onChanged} />
    </aside>
  );
}
