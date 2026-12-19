import { PhoneOff, Video } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button, Card, CardTitle, StatusPill, type StatusState } from "@/components/ui";
import type { PublisherStatus } from "@/features/stream/phonePublisher";
import type { CaptureDeps } from "./captureDeps";
import { headingText } from "./compass";
import type { PairCredential } from "./sessionApi";
import { useCaptureFlow, type CaptureFlow as Flow, type GpsState } from "./useCaptureFlow";

export const NOT_SECURE_MESSAGE =
  "This page is not secure, so the camera cannot open. Trust the laptop certificate (see setup).";
export const SESSION_ENDED_MESSAGE = "Session ended. Ask for a new code.";
const SHORT_PRIVACY_NOTE = "Camera only, no audio. Video is not recorded.";
const PRIVACY_NOTE =
  "Camera only, no audio. Your location is shared so observations land on the map. Video is not recorded.";
const COORDINATE_DECIMALS = 5;

const STREAM_PILL: Record<PublisherStatus, StatusState> = {
  connecting: "connecting",
  live: "live",
  reconnecting: "reconnecting",
  failed: "stream_offline",
  stopped: "stopped",
};

const GPS_PILL: Record<GpsState, StatusState> = {
  acquiring: "gps_acquiring",
  located: "gps_located",
  low_accuracy: "gps_low_accuracy",
  unavailable: "gps_unavailable",
};

function Alert({ children }: { children: string }) {
  return (
    <p role="alert" className="type-body rounded-sm bg-navy p-3 font-bold text-paper">
      {children}
    </p>
  );
}

function CameraPreview({ flow }: { flow: Flow }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = flow.stream;
  }, [flow.stream]);
  return (
    <video ref={videoRef} playsInline muted autoPlay className="size-full object-cover" aria-label="Camera preview" />
  );
}

function CameraText({ flow }: { flow: Flow }) {
  if (flow.camera === "on") return <p className="type-mono text-lime">Camera is on</p>;
  if (flow.camera === "paused") return <p className="type-mono text-lime">Camera is paused</p>;
  return <p className="type-mono text-paper">Camera is off</p>;
}

function PanelValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="type-caption text-paper/70">{label}</span>
      <span className="type-mono break-words text-paper">{value}</span>
    </div>
  );
}

/** What the phone itself reports. Battery is not here: the app does not collect it. */
function PositionPanel({ flow }: { flow: Flow }) {
  const { fix } = flow.gps;
  const position = fix ? `${fix.latitude.toFixed(COORDINATE_DECIMALS)}, ${fix.longitude.toFixed(COORDINATE_DECIMALS)}` : "—";
  const accuracy = fix && fix.accuracyM !== null ? `±${Math.round(fix.accuracyM)} m` : "—";
  return (
    <div role="group" aria-label="Phone position" className="flex flex-col gap-2 rounded-sm border border-navy-soft bg-navy/90 p-3">
      <StatusPill state={GPS_PILL[flow.gps.state]} channel="GPS" />
      <div className="grid grid-cols-3 gap-3">
        <PanelValue label="Position" value={position} />
        <PanelValue label="Heading" value={headingText(fix?.headingDeg ?? null)} />
        <PanelValue label="Accuracy" value={accuracy} />
      </div>
      {!fix && <p className="type-caption text-paper/70">{flow.gps.reason ?? "Waiting for a GPS fix. Indoors this can take a while."}</p>}
    </div>
  );
}

function StatusRow({ flow }: { flow: Flow }) {
  const stream = flow.streamStatus ? STREAM_PILL[flow.streamStatus] : "stream_offline";
  return (
    <div className="flex flex-wrap gap-2">
      <StatusPill state={stream} channel="Stream" />
      <StatusPill state={GPS_PILL[flow.gps.state]} channel="GPS" />
    </div>
  );
}

function ActiveView({ flow }: { flow: Flow }) {
  const stream = flow.streamStatus ? STREAM_PILL[flow.streamStatus] : "stream_offline";
  return (
    <>
      <header className="flex items-center justify-between gap-3 rounded-card border border-navy-soft bg-navy p-4">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-pill bg-lime text-navy">
            <Video aria-hidden strokeWidth={2} className="size-5" />
          </span>
          <div className="flex flex-col">
            <h1 className="type-card-title text-paper">Mappa Camera</h1>
            <CameraText flow={flow} />
          </div>
        </div>
        <StatusPill state={stream} channel="Stream" />
      </header>
      <section className="relative min-h-[60dvh] flex-1 overflow-hidden rounded-card border border-navy-soft bg-navy">
        <div className="absolute inset-0">
          <CameraPreview flow={flow} />
        </div>
        {flow.resolution && flow.camera !== "denied" && (
          <span className="type-mono absolute top-3 left-3 rounded-pill bg-navy/90 px-3 py-1 text-paper">Sending {flow.resolution}</span>
        )}
        <div className="absolute inset-x-3 bottom-3">
          <PositionPanel flow={flow} />
        </div>
      </section>
      {flow.cameraProblem && <Alert>{flow.cameraProblem}</Alert>}
      {flow.streamProblem && <Alert>{flow.streamProblem}</Alert>}
      <Card className="flex flex-col gap-3 rounded-card">
        <div className="flex items-center gap-3">
          {(flow.camera === "denied" || flow.camera === "error") && (
            <Button onClick={flow.retryCamera} className="flex-1">
              Try again
            </Button>
          )}
          {(flow.camera === "on" || flow.camera === "paused") && (
            <Button variant="accent" onClick={flow.togglePause} className="flex-1">
              {flow.camera === "paused" ? "Resume" : "Pause"}
            </Button>
          )}
          <Button variant="danger" onClick={flow.stop} aria-label="Stop" className="size-12 shrink-0 rounded-pill p-0">
            <PhoneOff aria-hidden strokeWidth={2} className="size-5" />
          </Button>
        </div>
        <p className="type-caption text-center text-slate">{SHORT_PRIVACY_NOTE}</p>
      </Card>
    </>
  );
}

function IntroView({ flow }: { flow: Flow }) {
  return (
    <Card className="flex flex-col gap-4">
      <h1 className="type-greeting">Join Mappa session?</h1>
      <p className="type-body">{PRIVACY_NOTE}</p>
      <Button size="lg" variant="accent" onClick={flow.join}>
        Join
      </Button>
    </Card>
  );
}

function View({ flow }: { flow: Flow }) {
  switch (flow.phase) {
    case "insecure":
      return (
        <Card>
          <Alert>{NOT_SECURE_MESSAGE}</Alert>
        </Card>
      );
    case "intro":
      return <IntroView flow={flow} />;
    case "joining":
      return (
        <Card>
          <CardTitle>Joining…</CardTitle>
        </Card>
      );
    case "pair_failed":
      return (
        <Card className="flex flex-col gap-3">
          <Alert>{flow.pairError ?? ""}</Alert>
          <Button onClick={flow.retryJoin}>Try again</Button>
        </Card>
      );
    case "active":
      return <ActiveView flow={flow} />;
    case "ended":
      return (
        <Card className="flex flex-col gap-3">
          <CardTitle>{SESSION_ENDED_MESSAGE}</CardTitle>
          <p className="type-body">The camera and location are off. You can close this page.</p>
        </Card>
      );
    case "stopped":
      return (
        <Card className="flex flex-col gap-3">
          <CardTitle>Session stopped</CardTitle>
          <p className="type-body">The camera and location are off. You can close this page.</p>
          <StatusRow flow={flow} />
        </Card>
      );
  }
}

interface CaptureFlowProps {
  credential: PairCredential;
  deps: CaptureDeps;
}

/** The phone's screens, from "Join?" to "Stopped". All behaviour lives in `useCaptureFlow`. */
export function CaptureFlow({ credential, deps }: CaptureFlowProps) {
  const flow = useCaptureFlow(credential, deps);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 bg-navy-deep p-4">
      <View flow={flow} />
    </main>
  );
}
