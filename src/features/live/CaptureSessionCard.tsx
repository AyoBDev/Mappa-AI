import { Button } from "@/components/ui";
import { transportLabel } from "@/features/pairing/deviceState";
import type { ConnectionPhase } from "@/features/pairing/usePhoneConnection";
import type { CaptureSessionStatus, TelemetryPoint } from "@/lib/schemas";

const COORDINATE_DECIMALS = 5;
const NO_VALUE = "—";
const DEFAULT_DEVICE_NAME = "Phone";

const PHASE_NOTES: Partial<Record<ConnectionPhase, string>> = {
  idle: "No phone connected. Press Connect phone, then scan the code with the phone camera.",
  creating: "Creating a session…",
  expired: "The code expired. Press Connect phone for a new one.",
  ended: "The session ended.",
  locked: "Pairing locked after too many wrong codes. Press Connect phone for a new session.",
  error: "Could not start a session.",
};

interface CaptureSessionCardProps {
  phase: ConnectionPhase;
  status: CaptureSessionStatus | null;
  /** The real six-digit code, or null when it is not known (for example after a reload). */
  pairingCode: string | null;
  /** When the unused code stops working; only shown before the phone has paired. */
  expiresAt: string | null;
  onEnd: () => void;
  /** Why the last End session failed, shown until it is tried again. */
  endError?: string | null;
}

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function positionText(point: TelemetryPoint | null): string {
  return point ? `${point.latitude.toFixed(COORDINATE_DECIMALS)}, ${point.longitude.toFixed(COORDINATE_DECIMALS)}` : "No GPS fix";
}

function accuracyText(point: TelemetryPoint | null): string {
  if (!point || point.accuracyM === null) return NO_VALUE;
  const accuracy = `±${Math.round(point.accuracyM)} m`;
  return point.headingDeg === null ? accuracy : `${accuracy} · ${Math.round(point.headingDeg)}°`;
}

function headline(phase: ConnectionPhase, pairingCode: string | null, expiresAt: string | null): string | null {
  if (phase === "waiting") {
    const code = pairingCode ? `Code ${pairingCode}` : "Waiting for the phone";
    return expiresAt ? `${code} · Expires ${clock(expiresAt)}` : code;
  }
  if (phase === "connected") return pairingCode ? `Code ${pairingCode}` : "Session paired";
  return null;
}

function Pair({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="type-caption text-slate">{label}</dt>
      <dd className="type-mono mt-1 text-navy">{value}</dd>
    </div>
  );
}

/** The paired phone: code, last GPS position, accuracy and how it is connected. Flat: no cards inside it. */
export function CaptureSessionCard({ phase, status, pairingCode, expiresAt, onEnd, endError = null }: CaptureSessionCardProps) {
  const point = status?.lastTelemetry ?? null;
  const canEnd = phase === "waiting" || phase === "connected";
  const line = headline(phase, pairingCode, expiresAt);
  return (
    <article className="flex flex-col gap-4 rounded-card border border-line bg-white p-6">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="type-card-title">Capture Session</h2>
          {line && <p className="type-mono text-slate">{line}</p>}
        </div>
        {canEnd && (
          <Button variant="danger" size="sm" onClick={onEnd}>
            End session
          </Button>
        )}
      </header>

      {endError && (
        <p role="alert" className="type-body rounded-sm bg-error-soft px-4 py-3 font-bold text-error">
          {endError}
        </p>
      )}

      {phase === "connected" ? (
        <>
          <dl className="grid grid-cols-2 gap-3 border-t border-line pt-4">
            <Pair label="GPS fix" value={positionText(point)} />
            <Pair label="Accuracy / heading" value={accuracyText(point)} />
          </dl>
          <div className="type-caption flex items-center justify-between gap-3 border-t border-line pt-3 text-slate">
            <span>{status?.deviceLabel ?? DEFAULT_DEVICE_NAME}</span>
            <span className="type-mono text-navy">{transportLabel(status?.transport ?? null)}</span>
          </div>
        </>
      ) : (
        PHASE_NOTES[phase] && <p className="type-body text-slate">{PHASE_NOTES[phase]}</p>
      )}
    </article>
  );
}
