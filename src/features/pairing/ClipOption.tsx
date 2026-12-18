import { Button, Caption } from "@/components/ui";
import { MISSING_CLIP_MESSAGE } from "@/features/stream/prerecordedSource";

interface ClipOptionProps {
  /** true: the clip file exists. false: it is missing. null: still checking. */
  available: boolean | null;
  onUse: () => void;
}

/** The fallback when no phone video is possible. The clip is clearly not live (CORE section 2, rule 8). */
export function ClipOption({ available, onUse }: ClipOptionProps) {
  return (
    <div className="flex flex-col items-start gap-1">
      <Button variant="secondary" size="sm" disabled={available !== true} onClick={onUse}>
        Use prerecorded clip
      </Button>
      <Caption>Plays a recorded clip through the same AI. It is not live.</Caption>
      {available === false && <Caption className="font-bold">{MISSING_CLIP_MESSAGE}</Caption>}
    </div>
  );
}
