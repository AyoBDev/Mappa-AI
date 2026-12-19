import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { MapPinPlus } from "lucide-react";
import { Button, LabelTag } from "@/components/ui";
import type { ManualLocation } from "@/features/observations/captureObservation";
import { parseManualLocation } from "./manualLocation";

const SHORT_ID_LENGTH = 8;
/** Ids longer than this are shortened for the banner (the link keeps the full id). */
const LONG_ID_LENGTH = 12;
const ISO_TIME_START = 11;
const ISO_TIME_END = 19;

export type SaveOutcome = { kind: "saved"; observationId: string } | { kind: "failed"; message: string };

export interface SaveRequest {
  note: string | undefined;
  manualLocation: ManualLocation | undefined;
}

interface SaveObservationCardProps {
  /** What would be saved: `possible pothole · 0.43` or `Whole frame`. */
  badgeText: string;
  /** The analysed frame's own timestamp (ISO, UTC). */
  frameTimestamp: string | null;
  /** The phone has sent a GPS position recently enough for the server to use it. */
  hasRecentGps: boolean;
  /** Why saving is not possible right now, or null when it is. */
  disabledReason: string | null;
  saving: boolean;
  outcome: SaveOutcome | null;
  onSave: (request: SaveRequest) => void;
}

function shortId(id: string): string {
  return id.length > LONG_ID_LENGTH ? id.slice(0, SHORT_ID_LENGTH) : id;
}

function utcClock(iso: string): string {
  return `${new Date(iso).toISOString().slice(ISO_TIME_START, ISO_TIME_END)} UTC`;
}

const FIELD_CLASS = "type-body w-full rounded-sm border border-line bg-mist px-4 py-3 text-navy placeholder:text-slate focus:border-navy focus:bg-white focus:outline-none";

/** Saves the selected detection (or the whole frame) as an observation. It always starts as needs review. */
export function SaveObservationCard({ badgeText, frameTimestamp, hasRecentGps, disabledReason, saving, outcome, onSave }: SaveObservationCardProps) {
  const [note, setNote] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [invalidReason, setInvalidReason] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (disabledReason || saving) return;
    // The server prefers a recent GPS fix, so typed coordinates only matter when there is none.
    const place = hasRecentGps ? ({ kind: "none" } as const) : parseManualLocation(latitude, longitude);
    if (place.kind === "invalid") {
      setInvalidReason(place.reason);
      return;
    }
    setInvalidReason(null);
    onSave({ note: note.trim() || undefined, manualLocation: place.kind === "place" ? place.location : undefined });
  }

  const typedPlace = !hasRecentGps && parseManualLocation(latitude, longitude).kind === "place";

  return (
    <article className="flex flex-col gap-4 rounded-card border border-line bg-white p-6">
      <header className="flex items-start justify-between gap-2">
        <div>
          <h2 className="type-card-title">Save observation</h2>
          <p className="type-caption text-slate">Keep the analysed frame and this detection as evidence on the map</p>
        </div>
        <span className="type-mono rounded-pill bg-lime px-3 py-1">{badgeText}</span>
      </header>

      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-2">
          <span className="type-body font-bold">Field note (optional)</span>
          <textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="What did you see?" className={FIELD_CLASS} />
        </label>

        {!hasRecentGps && (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="type-caption font-bold text-slate">Manual lat (fallback)</span>
                <input inputMode="decimal" value={latitude} onChange={(event) => setLatitude(event.target.value)} className={`${FIELD_CLASS} type-mono`} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="type-caption font-bold text-slate">Manual lon (fallback)</span>
                <input inputMode="decimal" value={longitude} onChange={(event) => setLongitude(event.target.value)} className={`${FIELD_CLASS} type-mono`} />
              </label>
            </div>
            <p className="type-caption text-slate">No recent GPS from the phone. Leave both empty to save without a location.</p>
            {typedPlace && <LabelTag kind="manual_location" className="self-start" />}
          </div>
        )}

        {invalidReason && (
          <p role="alert" className="type-body rounded-sm bg-error-soft px-4 py-3 font-bold text-error">
            {invalidReason}
          </p>
        )}

        <footer className="flex items-center justify-between gap-3">
          <span className="type-mono text-slate">{frameTimestamp ? utcClock(frameTimestamp) : "—"}</span>
          <Button type="submit" disabled={saving || disabledReason !== null}>
            <MapPinPlus aria-hidden className="size-5" />
            {saving ? "Saving…" : "Save observation"}
          </Button>
        </footer>
        {disabledReason && <p className="type-caption text-slate">{disabledReason}</p>}
      </form>

      {/* A blocked try replaces the last result, so an old "Saved" never reads as this one. */}
      {outcome?.kind === "saved" && !invalidReason && (
        <div role="status" aria-label="Save result" className="type-body flex items-center justify-between gap-3 rounded-sm bg-success-soft px-4 py-3 font-bold text-success">
          <span>Saved {shortId(outcome.observationId)} · Needs review</span>
          <Link to={`/command/map?obs=${outcome.observationId}`} className="underline">
            Open in map
          </Link>
        </div>
      )}
      {outcome?.kind === "failed" && !invalidReason && (
        <p role="alert" className="type-body rounded-sm bg-error-soft px-4 py-3 font-bold text-error">
          {outcome.message}
        </p>
      )}
    </article>
  );
}
