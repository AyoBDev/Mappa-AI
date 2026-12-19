import { useOutletContext } from "react-router-dom";
import type { CaptureDeps } from "@/features/observations/useCaptureObservation";
import type { ObservationsState } from "@/features/observations/useObservations";
import type { PhoneConnection } from "@/features/pairing/usePhoneConnection";
import type { LiveVision } from "@/features/vision/useLiveVision";
import type { DomainName } from "@/lib/schemas";

/**
 * What the shell owns and hands to every workspace. The phone connection, the live vision loop
 * and the active domain live here, so switching tabs never drops the video.
 */
export interface CommandContext {
  phone: PhoneConnection;
  vision: LiveVision;
  domain: DomainName;
  setDomain: (domain: DomainName) => void;
  observations: ObservationsState;
  /** Tests pass a fake save; the app saves through the API. */
  captureDeps?: CaptureDeps;
}

export function useCommandContext(): CommandContext {
  return useOutletContext<CommandContext>();
}
