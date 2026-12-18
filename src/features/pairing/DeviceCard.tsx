import { Caption, Card, CardTitle, type StatusState } from "@/components/ui";
import type { CaptureSessionStatus } from "@/lib/schemas";
import { formatClockDuration, gpsStateForTelemetry, transportLabel, type DeviceGpsState } from "./deviceState";

const GPS_TEXT: Record<DeviceGpsState, string> = {
  waiting: "Waiting for first fix",
  located: "Located",
  low_accuracy: "Low accuracy",
  stale: "No recent fix",
};

const COORDINATE_DECIMALS = 5;

function cameraText(pill: StatusState): string {
  if (pill === "live") return "Streaming";
  if (pill === "reconnecting") return "Reconnecting";
  if (pill === "connecting") return "Connecting";
  return "No live video";
}

function sessionDuration(status: CaptureSessionStatus, nowMs: number): string | null {
  if (!status.startedAt) return null;
  const endMs = status.endedAt ? Date.parse(status.endedAt) : nowMs;
  return formatClockDuration(endMs - Date.parse(status.startedAt));
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="type-caption text-slate">{label}</dt>
      <dd className="type-body font-bold">{value}</dd>
    </div>
  );
}

interface DeviceCardProps {
  status: CaptureSessionStatus | null;
  streamPill: StatusState;
  nowMs: number;
}

export function DeviceCard({ status, streamPill, nowMs }: DeviceCardProps) {
  if (!status || !status.deviceLabel) {
    return (
      <Card>
        <CardTitle>Device</CardTitle>
        <Caption>No device paired.</Caption>
      </Card>
    );
  }
  const point = status.lastTelemetry;
  const duration = sessionDuration(status, nowMs);
  return (
    <Card>
      <CardTitle>Device</CardTitle>
      <dl className="mt-2 flex flex-col gap-1">
        <Row label="Phone" value={status.deviceLabel} />
        <Row label="Camera" value={cameraText(streamPill)} />
        <Row label="GPS" value={GPS_TEXT[gpsStateForTelemetry(point, nowMs)]} />
        {point && (
          <>
            <Row
              label="Position"
              value={`${point.latitude.toFixed(COORDINATE_DECIMALS)}, ${point.longitude.toFixed(COORDINATE_DECIMALS)}`}
            />
            {point.accuracyM !== null && <Row label="Accuracy" value={`±${Math.round(point.accuracyM)} m`} />}
            <Row label="Last position" value={new Date(point.receivedAt).toLocaleTimeString("en-GB")} />
          </>
        )}
        {duration && <Row label="Session" value={duration} />}
        <Row label="Transport" value={transportLabel(status.transport)} />
      </dl>
    </Card>
  );
}
