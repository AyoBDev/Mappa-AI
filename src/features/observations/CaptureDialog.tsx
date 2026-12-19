import { Button, Caption, Card, CardTitle, LabelTag } from "@/components/ui";
import type { ManualLocation } from "./captureObservation";

const COORDINATE_DECIMALS = 4;

interface CaptureDialogProps {
  targetLabel: string;
  /** The phone has sent a GPS point recently enough for the server to use it. */
  hasRecentGps: boolean;
  /** A place the operator picked on the map (only used when there is no recent GPS). */
  manualLocation: ManualLocation | null;
  saving: boolean;
  error: string | null;
  onPickOnMap: () => void;
  onSave: () => void;
  onCancel: () => void;
}

function formatPlace({ latitude, longitude }: ManualLocation): string {
  return `${latitude.toFixed(COORDINATE_DECIMALS)}, ${longitude.toFixed(COORDINATE_DECIMALS)}`;
}

function LocationChoice({ hasRecentGps, manualLocation, onPickOnMap }: Pick<CaptureDialogProps, "hasRecentGps" | "manualLocation" | "onPickOnMap">) {
  if (hasRecentGps) return <Caption>Location: the phone GPS position.</Caption>;
  if (manualLocation) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <LabelTag kind="manual_location" />
        <Caption>{formatPlace(manualLocation)}</Caption>
        <Button variant="ghost" size="sm" onClick={onPickOnMap}>
          Pick again
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <Caption>No recent GPS from the phone.</Caption>
      <Button variant="secondary" size="sm" onClick={onPickOnMap} className="self-start">
        Pick location on map
      </Button>
    </div>
  );
}

function saveButtonText(props: Pick<CaptureDialogProps, "saving" | "hasRecentGps" | "manualLocation">): string {
  if (props.saving) return "Saving…";
  if (props.hasRecentGps) return "Save observation";
  return props.manualLocation ? "Save with manual location" : "Save without location";
}

/** Confirms a capture. The observation is created by the server and always starts as needs review. */
export function CaptureDialog(props: CaptureDialogProps) {
  const { targetLabel, hasRecentGps, manualLocation, saving, error, onPickOnMap, onSave, onCancel } = props;
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-navy/40 p-4">
      <Card role="dialog" aria-label="Capture observation" aria-modal="true" className="flex w-full max-w-md flex-col gap-3">
        <CardTitle>Capture observation</CardTitle>
        <p className="type-body font-bold">{targetLabel}</p>
        <Caption>Saved as a candidate that needs review. The frame is the one the model analysed; people in it are blurred.</Caption>
        <LocationChoice hasRecentGps={hasRecentGps} manualLocation={manualLocation} onPickOnMap={onPickOnMap} />
        {error && (
          <p role="alert" className="type-body rounded-sm bg-navy p-3 font-bold text-paper">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <Button variant="accent" disabled={saving} onClick={onSave}>
            {saveButtonText(props)}
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </Card>
    </div>
  );
}
