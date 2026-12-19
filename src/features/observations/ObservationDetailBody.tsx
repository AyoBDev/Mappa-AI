import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import { Caption, LabelTag } from "@/components/ui";
import { DomainLensPanel } from "@/features/domains/DomainLensPanel";
import { DomainTabs } from "@/features/domains/DomainTabs";
import { useDataSource } from "@/lib/DataSourceProvider";
import {
  storedDetectionSchema,
  storedInferenceSchema,
  type DomainName,
  type ObservationDetail,
  type PromptSpec,
} from "@/lib/schemas";
import { useAsync } from "@/lib/useAsync";
import { EvidenceImage, formatScore } from "./EvidenceImage";
import { formatObservedAt, observationTitle, reviewStateText } from "./format";
import { ReviewButtons } from "./ReviewButtons";
import { ReviewHistory } from "./ReviewHistory";

const SYNTHETIC_COORDINATES_NOTE = "Coordinates are synthetic, not a real asset location.";

interface ObservationDetailBodyProps {
  observationId: string;
  domain: DomainName;
  /** On the detail page: also show prompt set and model details, and the four lens tabs. */
  extended?: boolean;
  /** When set, the four lenses live on their own screen: show a link there instead of one lens. */
  lensesHref?: string;
  onDomainChange?: (domain: DomainName) => void;
  onChanged: () => void;
}

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex flex-col">
      <dt className="type-caption text-slate">{term}</dt>
      <dd className="type-body font-semibold break-words">{children}</dd>
    </div>
  );
}

function locationText(observation: ObservationDetail): string | null {
  if (observation.latitude === null || observation.longitude === null) return null;
  const parts = [`${observation.latitude.toFixed(5)}, ${observation.longitude.toFixed(5)}`];
  if (observation.locationAccuracyM !== null) parts.push(`±${Math.round(observation.locationAccuracyM)} m`);
  parts.push(observation.locationSource);
  return parts.join(" · ");
}

function Alert({ message }: { message: string }) {
  return (
    <p role="alert" className="type-caption rounded-sm bg-navy p-2 font-bold text-paper">
      {message}
    </p>
  );
}

/** Everything the drawer and the detail page share. */
export function ObservationDetailBody({ observationId, domain, extended = false, lensesHref, onDomainChange, onChanged }: ObservationDetailBodyProps) {
  const source = useDataSource();
  const record = useAsync(() => source.getObservation(observationId), [source, observationId]);
  const pack = useAsync(() => source.getDomainPack(domain), [source, domain]);

  if (record.error) return <Alert message={record.error.message} />;
  const observation = record.data;
  if (!observation) return <Caption>Loading observation…</Caption>;

  const detection = storedDetectionSchema.safeParse(observation.detection);
  const inference = storedInferenceSchema.safeParse(observation.inference);
  const prompts: PromptSpec[] = pack.data?.prompts ?? [];
  const location = locationText(observation);
  const model = inference.success ? inference.data : null;

  function reviewed() {
    record.reload();
    onChanged();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="type-card-title">{observationTitle(observation)}</h2>
        {observation.isSynthetic && <LabelTag kind="synthetic" />}
        {observation.locationSource === "manual" && <LabelTag kind="manual_location" />}
      </div>

      <EvidenceImage
        src={observation.evidenceUrl}
        alt={`Evidence for ${observation.id}`}
        detection={detection.success ? detection.data : null}
      />

      <section className="flex flex-col gap-2">
        <h3 className="type-card-title">Review</h3>
        <ReviewButtons observationId={observation.id} prompts={prompts} onReviewed={reviewed} />
        <ReviewHistory actions={observation.reviewHistory} />
      </section>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
        <Row term="ID">{observation.id}</Row>
        <Row term="Review state">{reviewStateText(observation.reviewState)}</Row>
        <Row term="Source">{observation.sourceType}</Row>
        <Row term="Observed">{formatObservedAt(observation.observedAt)}</Row>
        <Row term="Location">{location ?? "No location recorded"}</Row>
        <Row term="Current class">{observation.classKey ?? "none"}</Row>
        <Row term="Original class">{observation.originalClassKey ?? "none"}</Row>
        {observation.operatorNote && <Row term="Note">{observation.operatorNote}</Row>}
        {model && (
          <Row term="Model">
            {[model.modelName, model.computeDevice, model.inferenceMs != null ? `${model.inferenceMs} ms` : null].filter(Boolean).join(" · ")}
          </Row>
        )}
        {detection.success && <Row term="Model score">{formatScore(detection.data.score)}</Row>}
        {extended && model && (
          <>
            <Row term="Model provider">{model.modelProvider ?? "unknown"}</Row>
            <Row term="Model version">{model.modelVersion ?? "unknown"}</Row>
            <Row term="Prompt set">
              {model.promptSetId ?? "unknown"} v{model.promptSetVersion ?? "?"}
            </Row>
          </>
        )}
      </dl>
      {observation.isSynthetic && <Caption>{SYNTHETIC_COORDINATES_NOTE}</Caption>}


      {lensesHref ? (
        <Link to={lensesHref} className="type-body font-bold underline">
          View the four domain lenses →
        </Link>
      ) : (
        <section className="flex flex-col gap-2">
          <h3 className="type-card-title">Domain lens</h3>
          {extended && onDomainChange && <DomainTabs value={domain} onChange={onDomainChange} className="flex-wrap" />}
          <DomainLensPanel observationId={observation.id} domain={domain} />
        </section>
      )}
    </div>
  );
}
