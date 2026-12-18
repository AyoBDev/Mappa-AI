import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button, LabelTag, StatusPill } from "@/components/ui";
import { AskMappaCard } from "@/features/ask/AskMappaCard";
import { DomainTabs } from "@/features/domains/DomainTabs";
import { useActiveDomain } from "@/features/domains/useActiveDomain";
import { MappaMap } from "@/features/map/MappaMap";
import { createBrowserPhoneDeps } from "@/features/pairing/phoneConnectionDeps";
import { DeviceCard } from "@/features/pairing/DeviceCard";
import { gpsPillState } from "@/features/pairing/deviceState";
import { PhoneConnectionPanel } from "@/features/pairing/PhoneConnectionPanel";
import { usePhoneConnection, type PhoneConnection, type PhoneConnectionDeps } from "@/features/pairing/usePhoneConnection";
import { CaptureDialog } from "@/features/observations/CaptureDialog";
import { useCaptureDialog, type CaptureDeps } from "@/features/observations/useCaptureDialog";
import { ObservationDrawer } from "@/features/observations/ObservationDrawer";
import { ObservationList } from "@/features/observations/ObservationList";
import { useObservations } from "@/features/observations/useObservations";
import { AIViewPanel } from "@/features/vision/AIViewPanel";
import { PILL_FOR_STATUS } from "@/features/vision/AIStatusPill";
import { EventTimeline } from "@/features/vision/EventTimeline";
import { ROAD_USER_PHRASES } from "@/features/vision/roadUsers";
import { useLiveVision, type LiveVision, type LiveVisionDeps, type TimelineEvent } from "@/features/vision/useLiveVision";
import { GPS_MATCH_WINDOW_MS } from "@/config";
import { useDataSource } from "@/lib/DataSourceProvider";
import { useAsync } from "@/lib/useAsync";

const HEADER_HEIGHT_CLASS = "h-16";
const BOTTOM_BAND_HEIGHT_CLASS = "h-80";

/** A phone is being connected or is connected: another session cannot be started on top. */
function isSessionBusy(phone: PhoneConnection): boolean {
  return phone.phase === "creating" || phone.phase === "waiting" || phone.phase === "connected";
}

function Header({ domain, onDomainChange, showDemoMode, phone, vision }: {
  domain: ReturnType<typeof useActiveDomain>[0];
  onDomainChange: ReturnType<typeof useActiveDomain>[1];
  showDemoMode: boolean;
  phone: PhoneConnection;
  vision: LiveVision;
}) {
  const lastPoint = phone.status?.lastTelemetry ?? null;
  const phoneIsPaired = phone.phase === "connected";
  return (
    <header className={`flex ${HEADER_HEIGHT_CLASS} shrink-0 items-center gap-3 bg-white px-edge`}>
      <h1 className="type-body min-w-0 truncate font-bold" title="Mappa · Infrastructure Intelligence">Mappa · Infrastructure Intelligence</h1>
      <DomainTabs value={domain} onChange={onDomainChange} />
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        {showDemoMode && <LabelTag kind="demo_mode" />}
        <StatusPill state={phone.pill} channel="Stream" />
        <StatusPill state={PILL_FOR_STATUS[vision.status]} channel="AI" />
        <StatusPill state={gpsPillState(phoneIsPaired, lastPoint, phone.nowMs)} channel="GPS" />
        <Button size="sm" disabled={isSessionBusy(phone)} onClick={phone.connect} className="shrink-0 whitespace-nowrap">
          Connect phone
        </Button>
      </div>
    </header>
  );
}

/** Left column: the phone connection (QR, then live video) and what the model found in it. */
function VideoColumn({ phone, vision, promptPhrases, selectedDetectionId, onSelectDetection, onCapture }: {
  phone: PhoneConnection;
  vision: LiveVision;
  promptPhrases: string[];
  selectedDetectionId: string | null;
  onSelectDetection: (id: string) => void;
  onCapture?: () => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PhoneConnectionPanel phone={phone} />
      <AIViewPanel
        frame={vision.frame}
        status={vision.status}
        reason={vision.reason}
        promptPhrases={promptPhrases}
        roadUserPhrases={ROAD_USER_PHRASES}
        nowMs={phone.nowMs}
        selectedId={selectedDetectionId}
        onSelect={onSelectDetection}
        onCapture={onCapture}
        onRetry={vision.retry}
      />
    </div>
  );
}

/** Right column: the event timeline, the device card and the working Ask card. */
function SideColumn({ domain, selectedId, onOpenObservation, phone, vision, onCaptureEvent }: {
  domain: ReturnType<typeof useActiveDomain>[0];
  selectedId: string | null;
  onOpenObservation: (id: string) => void;
  phone: PhoneConnection;
  vision: LiveVision;
  onCaptureEvent?: (event: TimelineEvent) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <EventTimeline events={vision.events} onCapture={onCaptureEvent} />
      <DeviceCard status={phone.status} streamPill={phone.pill} nowMs={phone.nowMs} />
      <Link to="/demo" className="type-caption inline-block font-bold underline">
        Demo checklist and reset
      </Link>
      <AskMappaCard domain={domain} selectedObservationId={selectedId ?? undefined} onOpenObservation={onOpenObservation} />
    </div>
  );
}

interface CommandProps {
  /** Tests pass fakes; the app uses the real API and browser. */
  phoneDeps?: PhoneConnectionDeps;
  visionDeps?: Partial<LiveVisionDeps>;
  captureDeps?: CaptureDeps;
}

export default function Command({ phoneDeps, visionDeps, captureDeps }: CommandProps) {
  const deps = useMemo(() => phoneDeps ?? createBrowserPhoneDeps(), [phoneDeps]);
  const phone = usePhoneConnection(deps);
  const [domain, setDomain] = useActiveDomain();
  const dataSource = useDataSource();
  const pack = useAsync(() => dataSource.getDomainPack(domain), [dataSource, domain]);
  const promptPhrases = pack.data?.prompts.map((prompt) => prompt.phrase) ?? [];
  const { observations, error, hasSynthetic, refresh } = useObservations();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const lastPoint = phone.phase === "connected" ? phone.status?.lastTelemetry : null;
  const vision = useLiveVision({
    source: phone.source,
    // Analyse only while frames are really arriving: a frozen picture must never be analysed.
    enabled: phone.phase === "connected" && phone.framesAreFresh,
    domainPackId: domain,
    captureSessionId: phone.created?.sessionId ?? null,
    hasLocation: lastPoint !== null && lastPoint !== undefined,
    deps: visionDeps,
  });
  const [selectedDetectionId, setSelectedDetectionId] = useState<string | null>(null);
  const sessionId = phone.created?.sessionId ?? null;
  const hasRecentGps = lastPoint !== null && lastPoint !== undefined && phone.nowMs - Date.parse(lastPoint.receivedAt) <= GPS_MATCH_WINDOW_MS;
  const captureDialog = useCaptureDialog({
    captureSessionId: sessionId,
    hasRecentGps,
    deps: captureDeps,
    // Only now, after the server confirmed the save, does the list refresh and the drawer open on the new observation.
    onSaved: (observationId) => {
      refresh();
      setSelectedId(observationId);
    },
  });
  const canCapture = sessionId !== null;
  const devicePosition = lastPoint ? { latitude: lastPoint.latitude, longitude: lastPoint.longitude, accuracyM: lastPoint.accuracyM } : null;

  return (
    <div className="flex h-dvh flex-col bg-mist">
      <Header domain={domain} onDomainChange={setDomain} showDemoMode={hasSynthetic} phone={phone} vision={vision} />
      <main className="grid min-h-0 flex-1 grid-cols-[62fr_38fr] gap-4 overflow-y-auto p-edge">
        <VideoColumn
          phone={phone}
          vision={vision}
          promptPhrases={promptPhrases}
          selectedDetectionId={selectedDetectionId}
          onSelectDetection={setSelectedDetectionId}
          onCapture={canCapture && vision.frame && selectedDetectionId ? () => captureDialog.openForSelection(vision.frame!, selectedDetectionId) : undefined}
        />
        <SideColumn domain={domain} selectedId={selectedId} onOpenObservation={setSelectedId} phone={phone} vision={vision} onCaptureEvent={canCapture ? captureDialog.openForEvent : undefined} />
      </main>
      <section aria-label="Map and observations" className={`grid ${BOTTOM_BAND_HEIGHT_CLASS} shrink-0 grid-cols-[62fr_38fr] gap-4 px-edge pb-edge`}>
        <MappaMap observations={observations} selectedId={selectedId} onPinClick={setSelectedId} devicePosition={devicePosition} onMapClick={captureDialog.pickingPlace ? captureDialog.placePicked : undefined} pickingPlace={captureDialog.pickingPlace} className="h-full" />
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
      {captureDialog.target && !captureDialog.pickingPlace && (
        <CaptureDialog
          targetLabel={captureDialog.target.label}
          hasRecentGps={hasRecentGps}
          manualLocation={captureDialog.manualLocation}
          saving={captureDialog.capture.saving}
          error={captureDialog.capture.error}
          onPickOnMap={captureDialog.startPickingPlace}
          onSave={captureDialog.save}
          onCancel={captureDialog.cancel}
        />
      )}
      {captureDialog.capture.notice && (
        <p role="status" className="type-body fixed right-edge bottom-edge z-40 rounded-sm bg-navy px-4 py-2 font-bold text-lime">
          {captureDialog.capture.notice}
        </p>
      )}
      {selectedId && (
        <ObservationDrawer observationId={selectedId} domain={domain} onClose={() => setSelectedId(null)} onChanged={refresh} />
      )}
    </div>
  );
}
