import { ScanLine } from "lucide-react";
import { useState } from "react";
import { Button, LabelTag, StatusPill } from "@/components/ui";
import { DOMAIN_TABS } from "@/features/domains/DomainTabs";
import { captureObservation, type CaptureTarget } from "@/features/observations/captureObservation";
import { useCaptureObservation } from "@/features/observations/useCaptureObservation";
import { CaptureSessionCard } from "@/features/live/CaptureSessionCard";
import { DetectionStrip } from "@/features/live/DetectionStrip";
import { LiveStage } from "@/features/live/LiveStage";
import { SaveObservationCard, type SaveOutcome, type SaveRequest } from "@/features/live/SaveObservationCard";
import { badgeTextFor, targetForEvent, targetForSelection } from "@/features/live/captureTarget";
import { useHeldFrame } from "@/features/live/useHeldFrame";
import { ConnectPhoneCard } from "@/features/pairing/ConnectPhoneCard";
import { gpsPillState } from "@/features/pairing/deviceState";
import { RELOAD_HINT } from "@/features/pairing/PhoneConnectionPanel";
import type { PhoneConnection } from "@/features/pairing/usePhoneConnection";
import { MISSING_CLIP_MESSAGE } from "@/features/stream/prerecordedSource";
import { transportChipText } from "@/features/stream/frameRate";
import { AIStatusPill } from "@/features/vision/AIStatusPill";
import { EventTimeline } from "@/features/vision/EventTimeline";
import { ROAD_USER_PHRASES } from "@/features/vision/roadUsers";
import type { AnalysedFrame, TimelineEvent } from "@/features/vision/useLiveVision";
import { GPS_MATCH_WINDOW_MS } from "@/config";
import { useDataSource } from "@/lib/DataSourceProvider";
import { useAsync } from "@/lib/useAsync";
import type { DomainName } from "@/lib/schemas";
import { usePageTitle } from "@/lib/usePageTitle";
import { useCommandContext } from "./useCommandContext";

const TIMELINE_COLLAPSED_ROWS = 5;
const DEFAULT_DEVICE_NAME = "phone";
const NOTHING_TO_SAVE_REASON = "Connect a phone and wait for an analysed frame to save an observation.";

/** A phone is being connected or is connected: another session cannot be started on top. */
function isSessionBusy(phone: PhoneConnection): boolean {
  return phone.phase === "creating" || phone.phase === "waiting" || phone.phase === "connected";
}

function DomainSelect({ value, onChange }: { value: DomainName; onChange: (domain: DomainName) => void }) {
  return (
    <select
      aria-label="Active domain pack"
      value={value}
      onChange={(event) => onChange(event.target.value as DomainName)}
      className="type-body rounded-pill border border-line bg-mist px-4 py-2 font-semibold focus:border-navy"
    >
      {DOMAIN_TABS.map((tab) => (
        <option key={tab.value} value={tab.value}>
          Pack: {tab.label}
        </option>
      ))}
    </select>
  );
}

function IdleStage({ clipAvailable }: { clipAvailable: boolean | null }) {
  return (
    <div data-testid="video-stage" className="flex aspect-video max-h-[62vh] w-full items-center justify-center rounded-sm bg-navy p-6 text-center">
      <div className="flex max-w-md flex-col gap-2">
        <p className="type-body text-paper">No phone connected. Live video appears here once a phone is paired.</p>
        <p className="type-caption text-paper">{RELOAD_HINT}</p>
        <p className="type-caption text-paper">A prerecorded clip plays through the same AI. It is not live.</p>
        {clipAvailable === false && <p className="type-caption font-bold text-paper">{MISSING_CLIP_MESSAGE}</p>}
      </div>
    </div>
  );
}

function MessageStage({ message }: { message: string }) {
  return (
    <div className="flex aspect-video max-h-[62vh] w-full items-center justify-center rounded-sm bg-navy p-6 text-center">
      <p className="type-body font-bold text-paper">{message}</p>
    </div>
  );
}

function StageArea({ phone, held, selectedId, onSelect, onResume, frame }: {
  phone: PhoneConnection;
  held: boolean;
  selectedId: string;
  onSelect: (id: string) => void;
  onResume: () => void;
  frame: ReturnType<typeof useHeldFrame>["frame"];
}) {
  switch (phone.phase) {
    case "connected":
      return phone.source ? (
        <LiveStage
          frame={frame}
          held={held}
          selectedId={selectedId}
          onSelect={onSelect}
          onResume={onResume}
          videoElement={phone.source.getFrameElement()}
          streamPill={phone.pill}
          sessionCode={phone.created?.pairingCode ?? null}
          deviceName={phone.status?.deviceLabel ?? DEFAULT_DEVICE_NAME}
          nowMs={phone.nowMs}
        />
      ) : null;
    case "waiting":
    case "expired":
      return phone.created ? <ConnectPhoneCard flat session={phone.created} nowMs={phone.nowMs} onNewCode={phone.connect} /> : null;
    case "creating":
      return <MessageStage message="Creating a session…" />;
    case "ended":
      return <MessageStage message="Session ended. The phone was told to stop sending." />;
    case "locked":
      return <MessageStage message="Pairing locked: too many wrong codes, so this session was closed." />;
    case "error":
      return <MessageStage message={phone.error ?? "Could not start a session."} />;
    case "idle":
      return <IdleStage clipAvailable={phone.clipAvailable} />;
  }
}

/** What produced the boxes (CORE section 2, rule 2) and what the pack asked the model to find. */
function AnalysisCaption({ frame, promptPhrases }: { frame: AnalysedFrame; promptPhrases: string[] }) {
  const { model, computeDevice } = frame.result;
  return (
    <div className="flex flex-col gap-1">
      <p className="type-caption text-slate">
        Model {model.name} · {computeDevice} · scores are model scores, not probabilities
      </p>
      {promptPhrases.length > 0 && (
        <p className="type-caption text-slate">
          Looking for: {promptPhrases.join(", ")} · Road users: {ROAD_USER_PHRASES.join(", ")}
        </p>
      )}
    </div>
  );
}

/** Live Capture: the phone's stream, what the AI found on the analysed frame, and saving one finding. */
export default function LiveCapture() {
  usePageTitle("Live Capture");
  const { phone, vision, domain, setDomain, observations, captureDeps } = useCommandContext();
  const dataSource = useDataSource();
  const pack = useAsync(() => dataSource.getDomainPack(domain), [dataSource, domain]);
  const promptPhrases = pack.data?.prompts.map((prompt) => prompt.phrase) ?? [];
  const held = useHeldFrame(vision.frame);
  const [eventToSave, setEventToSave] = useState<TimelineEvent | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  const lastPoint = phone.phase === "connected" ? (phone.status?.lastTelemetry ?? null) : null;
  const hasRecentGps = lastPoint !== null && phone.nowMs - Date.parse(lastPoint.receivedAt) <= GPS_MATCH_WINDOW_MS;
  const capture = useCaptureObservation({
    capture: captureDeps?.capture ?? ((target, context) => captureObservation(target, context)),
    // Only after the server confirmed: the list refreshes and the stage goes back to live.
    onSaved: (observationId) => {
      setSavedId(observationId);
      setEventToSave(null);
      held.release();
      observations.refresh();
    },
  });

  const target: CaptureTarget | null = eventToSave ? targetForEvent(eventToSave) : held.frame ? targetForSelection(held.frame, held.selectedId) : null;
  const canSave = target !== null && phone.sessionId !== null;
  const outcome: SaveOutcome | null = capture.error ? { kind: "failed", message: capture.error } : savedId ? { kind: "saved", observationId: savedId } : null;

  /** A new thing to save was picked, so the last save's result no longer describes it. */
  function clearLastSaveResult() {
    setSavedId(null);
    capture.dismiss();
  }

  function selectOnStage(detectionId: string) {
    clearLastSaveResult();
    setEventToSave(null);
    held.select(detectionId);
  }

  function chooseTimelineEvent(event: TimelineEvent) {
    clearLastSaveResult();
    setEventToSave(event);
  }

  function save({ note, manualLocation }: SaveRequest) {
    if (!target || !phone.sessionId) return;
    setSavedId(null);
    void capture.save(target, { captureSessionId: phone.sessionId, note, manualLocation: hasRecentGps ? undefined : manualLocation });
  }

  const connected = phone.phase === "connected";
  /** Analyse right now, and let go of a held frame so the new result shows. */
  function inferNow() {
    clearLastSaveResult();
    held.release();
    vision.analyseNow();
  }
  const transport = phone.source ? transportChipText(phone.source.kind, phone.framesPerSecond) : null;

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <section className="flex min-w-0 flex-col gap-4 lg:col-span-8">
        <div className="flex flex-col gap-4 rounded-card border border-line bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="type-greeting">Live Field Stream</h1>
              <StatusPill state={phone.pill} channel="Stream" />
              {transport && <span className="type-mono rounded-pill bg-mist px-3 py-1">{transport}</span>}
              {phone.source?.kind === "prerecorded" && <LabelTag kind="prerecorded" />}
              {phone.source?.kind === "relay" && <LabelTag kind="fallback_relay" />}
              <AIStatusPill status={vision.status} reason={vision.reason} onRetry={vision.retry} />
              <StatusPill state={gpsPillState(connected, lastPoint, phone.nowMs)} channel="GPS" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <DomainSelect value={domain} onChange={setDomain} />
              <Button variant="primary" disabled={!connected} onClick={inferNow}>
                <ScanLine aria-hidden strokeWidth={2} className="size-4" />
                Infer frame
              </Button>
              {!connected && (
                <>
                  <Button disabled={isSessionBusy(phone)} onClick={phone.connect}>
                    Connect phone
                  </Button>
                  <Button variant="secondary" disabled={phone.clipAvailable !== true || isSessionBusy(phone)} onClick={phone.startClip}>
                    Use prerecorded clip
                  </Button>
                </>
              )}
            </div>
          </div>

          <StageArea phone={phone} frame={held.frame} held={held.held} selectedId={held.selectedId} onSelect={selectOnStage} onResume={() => held.release()} />

          {connected && held.frame && (
            <>
              <DetectionStrip detections={held.frame.result.detections} selectedId={held.selectedId} onSelect={selectOnStage} />
              <AnalysisCaption frame={held.frame} promptPhrases={promptPhrases} />
            </>
          )}
        </div>

        <EventTimeline
          events={vision.events}
          collapsedRows={TIMELINE_COLLAPSED_ROWS}
          onCapture={connected ? chooseTimelineEvent : undefined}
        />
      </section>

      <aside className="flex min-w-0 flex-col gap-6 lg:col-span-4">
        <CaptureSessionCard
          phase={phone.phase}
          status={phone.status}
          pairingCode={phone.created?.pairingCode ?? null}
          expiresAt={phone.created?.expiresAt ?? null}
          onEnd={phone.stop}
          endError={phone.endError}
        />
        <SaveObservationCard
          badgeText={badgeTextFor(held.frame, held.selectedId, eventToSave)}
          frameTimestamp={target?.frameTimestamp ?? null}
          hasRecentGps={hasRecentGps}
          disabledReason={canSave ? null : NOTHING_TO_SAVE_REASON}
          saving={capture.saving}
          outcome={outcome}
          onSave={save}
        />
      </aside>
    </div>
  );
}
