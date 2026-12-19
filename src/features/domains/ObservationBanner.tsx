import { LabelTag } from "@/components/ui";
import { EvidenceImage, formatScore } from "@/features/observations/EvidenceImage";
import { observationTitle, reviewChip, type ReviewChipTone } from "@/features/observations/format";
import { cn } from "@/lib/cn";
import type { Observation } from "@/lib/schemas";

const INFERENCE_ID_CHARS = 8;

const CHIP_CLASSES: Record<ReviewChipTone, string> = {
  neutral: "bg-mist text-navy",
  success: "bg-success-soft text-success",
  error: "bg-error-soft text-error",
  warning: "bg-warning-soft text-warning",
};

interface ObservationBannerProps {
  observation: Observation;
  /** The model's score for the saved detection, when the record kept one. */
  score: number | null;
  inferenceId: string | null;
}

/** The one stored observation that all four lenses read. */
export function ObservationBanner({ observation, score, inferenceId }: ObservationBannerProps) {
  const title = observationTitle(observation);
  const chip = reviewChip(observation.reviewState);
  const ids = inferenceId ? `${observation.id} · inference ${inferenceId.slice(0, INFERENCE_ID_CHARS)}` : observation.id;
  return (
    <article className="flex flex-col items-start gap-6 rounded-card border border-line bg-white p-6 md:flex-row md:items-center">
      <div className="relative w-full shrink-0 md:w-52">
        <EvidenceImage src={observation.evidenceUrl} alt={`Evidence for ${observation.id}`} />
        <span className="type-mono absolute bottom-2 left-2 rounded-pill bg-lime px-2 py-1 text-navy">
          {score === null ? title : `${title} · ${formatScore(score)}`}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="type-mono text-slate">{ids}</span>
          <span className={cn("type-caption rounded-pill px-3 py-1 font-bold", CHIP_CLASSES[chip.tone])}>{chip.text}</span>
          {observation.isSynthetic && <LabelTag kind="synthetic" />}
          {observation.locationSource === "manual" && <LabelTag kind="manual_location" />}
        </div>
        <h1 className="type-greeting">Same evidence, four lenses</h1>
        <p className="type-body text-slate">Each lens reads the same stored observation. Nothing here changes it.</p>
      </div>
    </article>
  );
}
