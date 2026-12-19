import { useCallback, useState } from "react";
import { WHOLE_FRAME } from "@/features/live/captureTarget";
import type { AnalysedFrame } from "@/features/vision/useLiveVision";

export interface HeldFrame {
  /** The frame the stage shows: the one held for saving, otherwise the newest analysed one. */
  frame: AnalysedFrame | null;
  held: boolean;
  /** A detection id, or WHOLE_FRAME (the default). */
  selectedId: string;
  /** Choosing anything holds the frame it was chosen on, so the saved evidence is what the operator saw. */
  select: (detectionId: string) => void;
  release: () => void;
}

/**
 * New analysed frames arrive about every 1.3 s with new detection ids. Without a hold, a box would
 * vanish before it could be saved. Choosing a detection pins that frame until the operator resumes.
 */
export function useHeldFrame(latest: AnalysedFrame | null): HeldFrame {
  const [held, setHeld] = useState<{ frame: AnalysedFrame; selectedId: string } | null>(null);

  const select = useCallback(
    (detectionId: string) => {
      setHeld((current) => {
        const frame = current?.frame ?? latest;
        return frame ? { frame, selectedId: detectionId } : current;
      });
    },
    [latest],
  );
  const release = useCallback(() => setHeld(null), []);

  return {
    frame: held?.frame ?? latest,
    held: held !== null,
    selectedId: held?.selectedId ?? WHOLE_FRAME,
    select,
    release,
  };
}
