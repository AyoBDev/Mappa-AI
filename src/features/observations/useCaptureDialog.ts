import { useCallback, useState } from "react";
import type { AnalysedFrame, TimelineEvent } from "@/features/vision/useLiveVision";
import { WHOLE_FRAME } from "@/features/vision/AIViewPanel";
import {
  captureObservation,
  type CaptureContext,
  type CaptureTarget,
  type CreatedObservation,
  type ManualLocation,
} from "./captureObservation";
import { useCaptureObservation, type CaptureState } from "./useCaptureObservation";

const WHOLE_FRAME_LABEL = "Whole frame";

export interface CaptureDeps {
  capture: (target: CaptureTarget, context: CaptureContext) => Promise<CreatedObservation>;
}

const defaultDeps: CaptureDeps = { capture: (target, context) => captureObservation(target, context) };

interface CaptureDialogOptions {
  /** The paired session; with none, nothing can be captured. */
  captureSessionId: string | null;
  hasRecentGps: boolean;
  onSaved: (observationId: string) => void;
  deps?: CaptureDeps;
}

export interface CaptureDialogState {
  /** What would be saved, or null while no dialog is open. */
  target: CaptureTarget | null;
  manualLocation: ManualLocation | null;
  /** The dialog steps aside while the operator clicks the map. */
  pickingPlace: boolean;
  capture: CaptureState;
  openForSelection: (frame: AnalysedFrame, selectedId: string) => void;
  openForEvent: (event: TimelineEvent) => void;
  startPickingPlace: () => void;
  placePicked: (place: ManualLocation) => void;
  save: () => void;
  cancel: () => void;
}

function targetFromSelection(frame: AnalysedFrame, selectedId: string): CaptureTarget | null {
  const { result } = frame;
  const base = { blob: frame.blob, inferenceId: result.inferenceId, frameTimestamp: result.frameTimestamp };
  if (selectedId === WHOLE_FRAME) return { ...base, detectionId: null, label: WHOLE_FRAME_LABEL };
  const detection = result.detections.find((candidate) => candidate.detectionId === selectedId);
  return detection ? { ...base, detectionId: detection.detectionId, label: detection.label } : null;
}

function targetFromEvent(event: TimelineEvent): CaptureTarget {
  return {
    blob: event.frameBlob,
    inferenceId: event.inferenceId,
    detectionId: event.detectionId,
    frameTimestamp: event.frameTimestamp,
    label: event.label,
  };
}

/** The capture dialog's state: what is being saved, an optional picked place, and the save itself. */
export function useCaptureDialog({ captureSessionId, hasRecentGps, onSaved, deps = defaultDeps }: CaptureDialogOptions): CaptureDialogState {
  const [target, setTarget] = useState<CaptureTarget | null>(null);
  const [manualLocation, setManualLocation] = useState<ManualLocation | null>(null);
  const [pickingPlace, setPickingPlace] = useState(false);
  const capture = useCaptureObservation({ capture: deps.capture, onSaved });

  const open = useCallback((next: CaptureTarget | null) => {
    if (!next) return;
    setTarget(next);
    setManualLocation(null);
    setPickingPlace(false);
  }, []);

  const close = useCallback(() => {
    setTarget(null);
    setManualLocation(null);
    setPickingPlace(false);
  }, []);

  const save = useCallback(() => {
    if (!target || !captureSessionId) return;
    // A picked place is only used when the phone has no recent GPS (the server prefers GPS anyway).
    const context: CaptureContext = { captureSessionId, manualLocation: hasRecentGps ? undefined : (manualLocation ?? undefined) };
    void capture.save(target, context).then((saved) => {
      if (saved) close();
    });
  }, [target, captureSessionId, hasRecentGps, manualLocation, capture, close]);

  return {
    target,
    manualLocation,
    pickingPlace,
    capture,
    openForSelection: (frame, selectedId) => open(targetFromSelection(frame, selectedId)),
    openForEvent: (event) => open(targetFromEvent(event)),
    startPickingPlace: () => setPickingPlace(true),
    placePicked: (place) => {
      setManualLocation(place);
      setPickingPlace(false);
    },
    save,
    cancel: () => {
      capture.dismiss();
      close();
    },
  };
}
