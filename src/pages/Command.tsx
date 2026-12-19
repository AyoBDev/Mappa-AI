import { useMemo } from "react";
import { Outlet } from "react-router-dom";
import { useActiveDomain } from "@/features/domains/useActiveDomain";
import { createBrowserPhoneDeps } from "@/features/pairing/phoneConnectionDeps";
import { useClipFromLink } from "@/features/pairing/useClipFromLink";
import { usePhoneConnection, type PhoneConnectionDeps } from "@/features/pairing/usePhoneConnection";
import type { CaptureDeps } from "@/features/observations/useCaptureObservation";
import { useObservations } from "@/features/observations/useObservations";
import { CommandHeader } from "@/features/shell/CommandHeader";
import { useLiveVision, type LiveVisionDeps } from "@/features/vision/useLiveVision";
import { GPS_MATCH_WINDOW_MS } from "@/config";
import type { CommandContext } from "./command/useCommandContext";

export interface CommandProps {
  /** Tests pass fakes; the app uses the real API and browser. */
  phoneDeps?: PhoneConnectionDeps;
  visionDeps?: Partial<LiveVisionDeps>;
  captureDeps?: CaptureDeps;
}

/**
 * The command centre shell. It owns the phone connection, the live AI loop and the active domain,
 * so they survive switching between Live Capture, Map & Review and Domain Lenses & Ask AI.
 */
export default function Command({ phoneDeps, visionDeps, captureDeps }: CommandProps) {
  const deps = useMemo(() => phoneDeps ?? createBrowserPhoneDeps(), [phoneDeps]);
  const phone = usePhoneConnection(deps);
  useClipFromLink(phone);
  const [domain, setDomain] = useActiveDomain();
  const observations = useObservations();

  const lastPoint = phone.phase === "connected" ? phone.status?.lastTelemetry : null;
  const vision = useLiveVision({
    source: phone.source,
    // Analyse only while frames are really arriving: a frozen picture must never be analysed.
    enabled: phone.phase === "connected" && phone.framesAreFresh,
    domainPackId: domain,
    captureSessionId: phone.sessionId,
    hasLocation: lastPoint !== null && lastPoint !== undefined && phone.nowMs - Date.parse(lastPoint.receivedAt) <= GPS_MATCH_WINDOW_MS,
    deps: visionDeps,
  });

  const context: CommandContext = { phone, vision, domain, setDomain, observations, captureDeps };

  return (
    <div className="flex h-dvh flex-col bg-mist text-navy">
      <div className="mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 flex-col gap-6 px-6 py-4">
        <CommandHeader domain={domain} health={vision.health} aiStatus={vision.status} aiReason={vision.reason} showDemoMode={observations.hasSynthetic} />
        <main className="min-h-0 flex-1 overflow-y-auto">
          <Outlet context={context} />
        </main>
      </div>
    </div>
  );
}
