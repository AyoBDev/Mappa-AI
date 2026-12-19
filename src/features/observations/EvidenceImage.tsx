import { useState } from "react";
import { cn } from "@/lib/cn";
import type { BBox } from "@/lib/schemas";

export const SCORE_DECIMALS = 2;

export function formatScore(score: number): string {
  return score.toFixed(SCORE_DECIMALS);
}

interface EvidenceImageProps {
  src: string | null;
  alt: string;
  /** The box the model returned for this observation (never invented here). */
  detection?: { bbox: BBox; label: string; score: number } | null;
  className?: string;
}

function percent(fraction: number): string {
  return `${fraction * 100}%`;
}

/** The saved evidence frame with the model's box drawn on it: 3 px lime + 1 px navy outer stroke. */
export function EvidenceImage({ src, alt, detection, className }: EvidenceImageProps) {
  const [broken, setBroken] = useState(false);

  if (!src || broken) {
    return (
      <div className={cn("flex aspect-video items-center justify-center rounded-sm bg-navy p-4 text-center text-paper", className)}>
        <p className="type-body">{src ? "Evidence image unavailable" : "No evidence image"}</p>
      </div>
    );
  }

  const score = detection ? formatScore(detection.score) : "";
  return (
    <div className={cn("relative overflow-hidden rounded-sm bg-navy", className)}>
      <img src={src} alt={alt} onError={() => setBroken(true)} className="block w-full" />
      {detection && (
        <div
          data-testid="detection-box"
          role="group"
          aria-label={`Model box: ${detection.label}, model score ${score}`}
          className="absolute border-[3px] border-lime shadow-[0_0_0_1px_var(--color-navy),inset_0_0_0_1px_var(--color-navy)]"
          style={{
            left: percent(detection.bbox.x),
            top: percent(detection.bbox.y),
            width: percent(detection.bbox.width),
            height: percent(detection.bbox.height),
          }}
        >
          <span className="type-caption absolute -top-px left-0 -translate-y-full bg-navy px-2 font-bold whitespace-nowrap text-lime">
            {detection.label} · {score}
          </span>
        </div>
      )}
    </div>
  );
}
