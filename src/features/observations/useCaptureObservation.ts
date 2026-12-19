import { useCallback, useRef, useState } from "react";
import type { CaptureContext, CaptureTarget, CreatedObservation } from "./captureObservation";

export const SAVED_NOTICE = "Saved · needs review";
const NOT_SAVED_PREFIX = "Not saved: ";
const UNKNOWN_REASON = "something went wrong.";

/** What saving needs from outside: tests pass a fake, the app saves through the API. */
export interface CaptureDeps {
  capture: (target: CaptureTarget, context: CaptureContext) => Promise<CreatedObservation>;
}

interface CaptureOptions extends CaptureDeps {
  /** Called only after the server confirmed the save, so a pin never exists for an unsaved observation. */
  onSaved: (observationId: string) => void;
}

export interface CaptureState {
  saving: boolean;
  /** "Saved · needs review" after a confirmed save. */
  notice: string | null;
  /** "Not saved: <reason>" after a failed save. */
  error: string | null;
  save: (target: CaptureTarget, context: CaptureContext) => Promise<boolean>;
  dismiss: () => void;
}

function reasonFor(failure: unknown): string {
  return failure instanceof Error && failure.message ? failure.message : UNKNOWN_REASON;
}

export function useCaptureObservation({ capture, onSaved }: CaptureOptions): CaptureState {
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);

  const save = useCallback(
    async (target: CaptureTarget, context: CaptureContext) => {
      if (running.current) return false;
      running.current = true;
      setSaving(true);
      setNotice(null);
      setError(null);
      try {
        const created = await capture(target, context);
        setNotice(SAVED_NOTICE);
        onSaved(created.id);
        return true;
      } catch (failure) {
        setError(`${NOT_SAVED_PREFIX}${reasonFor(failure)}`);
        return false;
      } finally {
        running.current = false;
        setSaving(false);
      }
    },
    [capture, onSaved],
  );

  const dismiss = useCallback(() => {
    setNotice(null);
    setError(null);
  }, []);

  return { saving, notice, error, save, dismiss };
}
