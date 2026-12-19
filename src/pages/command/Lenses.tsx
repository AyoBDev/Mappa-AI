import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui";
import { AskMappaCard } from "@/features/ask/AskMappaCard";
import { DOMAIN_TABS } from "@/features/domains/DomainTabs";
import { LensCard } from "@/features/domains/LensCard";
import { ObservationBanner } from "@/features/domains/ObservationBanner";
import { useDomainViews } from "@/features/domains/useDomainViews";
import { observationTitle } from "@/features/observations/format";
import { useDataSource } from "@/lib/DataSourceProvider";
import { storedDetectionSchema, storedInferenceSchema } from "@/lib/schemas";
import { useAsync } from "@/lib/useAsync";
import { usePageTitle } from "@/lib/usePageTitle";
import { OBSERVATION_PARAM } from "./MapReview";
import { useCommandContext } from "./useCommandContext";

/** One stored observation seen through all four domain lenses, with the grounded Ask card beside it. */
export default function Lenses() {
  usePageTitle("Domain Lenses & Ask AI");
  const { domain, setDomain, observations } = useCommandContext();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const source = useDataSource();

  const observation =
    observations.observations.find((candidate) => candidate.id === params.get(OBSERVATION_PARAM)) ?? observations.observations[0] ?? null;
  const observationId = observation?.id ?? null;
  const views = useDomainViews(observationId);
  const detail = useAsync(() => (observationId ? source.getObservation(observationId) : Promise.resolve(null)), [source, observationId]);

  if (!observation) {
    return (
      <Card className="border border-line">
        <p className="type-body">
          {observations.loading ? "Loading observations…" : "No observations yet."} Save one from{" "}
          <Link to="/command" className="font-bold underline">
            Live Capture
          </Link>
          .
        </p>
      </Card>
    );
  }

  const detection = storedDetectionSchema.safeParse(detail.data?.detection);
  const inference = storedInferenceSchema.safeParse(detail.data?.inference);
  const rejected = observation.reviewState === "dismissed";

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <section className="flex flex-col gap-6 lg:col-span-8">
        <label className="type-caption flex max-w-sm flex-col gap-1 font-bold">
          Observation
          <select
            value={observation.id}
            onChange={(event) => setParams({ [OBSERVATION_PARAM]: event.target.value })}
            className="type-body h-10 rounded-pill border border-line bg-white px-4 font-medium"
          >
            {observations.observations.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.id} · {observationTitle(candidate)}
              </option>
            ))}
          </select>
        </label>
        <ObservationBanner
          observation={observation}
          score={detection.success ? detection.data.score : null}
          inferenceId={inference.success ? (inference.data.inferenceId ?? null) : null}
        />
        {rejected && <p className="type-caption font-bold">Rejected by reviewer: lenses shown for the record only.</p>}
        <div className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-2">
          {DOMAIN_TABS.map((tab) => (
            <LensCard key={tab.value} domain={tab.value} state={views[tab.value]} active={tab.value === domain} dimmed={rejected} onSelect={setDomain} />
          ))}
        </div>
      </section>
      <aside aria-label="Ask Mappa AI" className="lg:col-span-4">
        <AskMappaCard
          domain={domain}
          selectedObservationId={observation.id}
          onOpenObservation={(id) => navigate(`/command/map?${OBSERVATION_PARAM}=${id}`)}
        />
      </aside>
    </div>
  );
}
