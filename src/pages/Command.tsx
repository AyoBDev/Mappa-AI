import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, Caption, Card, CardTitle, LabelTag, StatusPill } from "@/components/ui";
import { AskMappaCard } from "@/features/ask/AskMappaCard";
import { DomainTabs } from "@/features/domains/DomainTabs";
import { useActiveDomain } from "@/features/domains/useActiveDomain";
import { MappaMap } from "@/features/map/MappaMap";
import { ObservationDrawer } from "@/features/observations/ObservationDrawer";
import { ObservationList } from "@/features/observations/ObservationList";
import { useObservations } from "@/features/observations/useObservations";

const HEADER_HEIGHT_CLASS = "h-16";
const BOTTOM_BAND_HEIGHT_CLASS = "h-80";
const NOT_YET_AVAILABLE_HINT = "Available after Block D";

function Header({ domain, onDomainChange, showDemoMode }: {
  domain: ReturnType<typeof useActiveDomain>[0];
  onDomainChange: ReturnType<typeof useActiveDomain>[1];
  showDemoMode: boolean;
}) {
  return (
    <header className={`flex ${HEADER_HEIGHT_CLASS} shrink-0 items-center gap-3 bg-white px-edge`}>
      <h1 className="type-body min-w-0 truncate font-bold" title="Mappa · Infrastructure Intelligence">Mappa · Infrastructure Intelligence</h1>
      <DomainTabs value={domain} onChange={onDomainChange} />
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        {showDemoMode && <LabelTag kind="demo_mode" />}
        <StatusPill state="stream_offline" channel="Stream" />
        <StatusPill state="ai_offline" channel="AI" />
        <StatusPill state="gps_offline" channel="GPS" />
        <Button size="sm" disabled title={NOT_YET_AVAILABLE_HINT} className="shrink-0 whitespace-nowrap">
          Connect phone
        </Button>
      </div>
    </header>
  );
}

/** Left column: stands in for live video and the AI view until Blocks D and E. */
function VideoColumn() {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex aspect-video max-h-[34vh] w-full items-center justify-center rounded-card bg-navy p-6 text-center">
        <p className="type-body text-paper">No phone connected. Live video appears here once a phone is paired.</p>
      </div>
      <Card className="flex items-center justify-between gap-4">
        <div>
          <CardTitle>AI view</CardTitle>
          <Caption>Nothing is analysed until a video stream is running.</Caption>
        </div>
        <Button disabled title={NOT_YET_AVAILABLE_HINT}>
          Capture
        </Button>
      </Card>
    </div>
  );
}

/** Right column: placeholders for the timeline and device, plus the working Ask card. */
function SideColumn({ domain, selectedId, onOpenObservation }: {
  domain: ReturnType<typeof useActiveDomain>[0];
  selectedId: string | null;
  onOpenObservation: (id: string) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card>
        <CardTitle>Event timeline</CardTitle>
        <Caption>No events yet.</Caption>
      </Card>
      <Card>
        <CardTitle>Device</CardTitle>
        <Caption>No device paired.</Caption>
        <Link to="/demo" className="type-caption mt-2 inline-block font-bold underline">
          Demo checklist and reset
        </Link>
      </Card>
      <AskMappaCard domain={domain} selectedObservationId={selectedId ?? undefined} onOpenObservation={onOpenObservation} />
    </div>
  );
}

export default function Command() {
  const [domain, setDomain] = useActiveDomain();
  const { observations, error, hasSynthetic, refresh } = useObservations();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  return (
    <div className="flex h-dvh flex-col bg-mist">
      <Header domain={domain} onDomainChange={setDomain} showDemoMode={hasSynthetic} />
      <main className="grid min-h-0 flex-1 grid-cols-[62fr_38fr] gap-4 overflow-y-auto p-edge">
        <VideoColumn />
        <SideColumn domain={domain} selectedId={selectedId} onOpenObservation={setSelectedId} />
      </main>
      <section aria-label="Map and observations" className={`grid ${BOTTOM_BAND_HEIGHT_CLASS} shrink-0 grid-cols-[62fr_38fr] gap-4 px-edge pb-edge`}>
        <MappaMap observations={observations} selectedId={selectedId} onPinClick={setSelectedId} className="h-full" />
        <div className="flex min-h-0 flex-col gap-2">
          {error ? (
            <p role="alert" className="type-body rounded-sm bg-navy p-3 font-bold text-paper">
              {error.message}
            </p>
          ) : (
            <ObservationList observations={observations} selectedId={selectedId} onSelect={setSelectedId} className="min-h-0 flex-1" />
          )}
        </div>
      </section>
      {selectedId && (
        <ObservationDrawer observationId={selectedId} domain={domain} onClose={() => setSelectedId(null)} onChanged={refresh} />
      )}
    </div>
  );
}
