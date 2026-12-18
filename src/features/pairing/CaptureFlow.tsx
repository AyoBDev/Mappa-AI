import { useEffect, useRef } from "react";
import { Button, Caption, Card, CardTitle, StatusPill, type StatusState } from "@/components/ui";
import type { PublisherStatus } from "@/features/stream/phonePublisher";
import type { CaptureDeps } from "./captureDeps";
import type { PairCredential } from "./sessionApi";
import { useCaptureFlow, type CaptureFlow as Flow, type GpsState } from "./useCaptureFlow";

export const NOT_SECURE_MESSAGE =
  "This page is not secure, so the camera cannot open. Trust the laptop certificate (see setup).";
export const SESSION_ENDED_MESSAGE = "Session ended. Ask for a new code.";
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
    <div className="aspect-video w-full overflow-hidden rounded-card bg-navy">
      <video ref={videoRef} playsInline muted autoPlay className="size-full object-cover" aria-label="Camera preview" />
    </div>
  );
}

function CameraIndicator({ flow }: { flow: Flow }) {
  if (flow.camera === "on") return <p className="type-body font-bold">Camera is on</p>;
  if (flow.camera === "paused") return <p className="type-body font-bold">Camera is paused</p>;
  return null;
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

function GpsDetails({ flow }: { flow: Flow }) {
  const { fix, reason } = flow.gps;
  if (fix) {
    const accuracy = fix.accuracyM === null ? "" : ` · ±${Math.round(fix.accuracyM)} m`;
    return (
      <Caption>
        {fix.latitude.toFixed(COORDINATE_DECIMALS)}, {fix.longitude.toFixed(COORDINATE_DECIMALS)}
        {accuracy}
      </Caption>
    );
  }
  return <Caption>{reason ?? "Waiting for a GPS fix. Indoors this can take a while."}</Caption>;
}

function ActiveView({ flow }: { flow: Flow }) {
  return (
    <>
      <CameraPreview flow={flow} />
      <Card className="flex flex-col gap-3">
        <CameraIndicator flow={flow} />
        {flow.resolution && flow.camera !== "denied" && <Caption>Sending {flow.resolution}</Caption>}
        <StatusRow flow={flow} />
        <GpsDetails flow={flow} />
        {flow.cameraProblem && <Alert>{flow.cameraProblem}</Alert>}
        {flow.streamProblem && <Alert>{flow.streamProblem}</Alert>}
        <div className="flex gap-2">
          {(flow.camera === "denied" || flow.camera === "error") && (
            <Button onClick={flow.retryCamera}>Try again</Button>
          )}
          {(flow.camera === "on" || flow.camera === "paused") && (
            <Button variant="secondary" onClick={flow.togglePause}>
              {flow.camera === "paused" ? "Resume" : "Pause"}
            </Button>
          )}
          <Button variant="secondary" onClick={flow.stop}>
            Stop
          </Button>
        </div>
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
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 bg-mist p-edge">
      <View flow={flow} />
    </main>
  );
}
