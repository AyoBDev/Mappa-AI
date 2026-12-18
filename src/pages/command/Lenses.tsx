import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Card, CardTitle } from "@/components/ui";
import { AskMappaCard } from "@/features/ask/AskMappaCard";
import { DomainLensPanel } from "@/features/domains/DomainLensPanel";
import { DomainTabs } from "@/features/domains/DomainTabs";
import { usePageTitle } from "@/lib/usePageTitle";
import { OBSERVATION_PARAM } from "./MapReview";
import { useCommandContext } from "./useCommandContext";

/**
 * Domain Lenses & Ask AI. Block U part 2 (U4, U5) redesigns this screen; until then it holds the
 * existing lens panel and the Ask card, inside the new shell.
 */
export default function Lenses() {
  usePageTitle("Domain Lenses & Ask AI");
  const { domain, setDomain, observations } = useCommandContext();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const observationId = params.get(OBSERVATION_PARAM) ?? observations.observations[0]?.id ?? null;

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <Card className="flex flex-col gap-4 border border-line lg:col-span-8">
        <CardTitle>Domain lens</CardTitle>
        <DomainTabs value={domain} onChange={setDomain} className="self-start" />
        {observationId ? (
          <DomainLensPanel observationId={observationId} domain={domain} />
        ) : (
          <p className="type-body">
            No observations yet. Save one from{" "}
            <Link to="/command" className="font-bold underline">
              Live Capture
            </Link>
            .
          </p>
        )}
      </Card>
      <div className="lg:col-span-4">
        <AskMappaCard
          domain={domain}
          selectedObservationId={observationId ?? undefined}
          onOpenObservation={(id) => navigate(`/command/map?${OBSERVATION_PARAM}=${id}`)}
        />
      </div>
    </div>
  );
}
