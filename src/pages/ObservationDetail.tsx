import { Link, useParams } from "react-router-dom";
import { Card } from "@/components/ui";
import { useActiveDomain } from "@/features/domains/useActiveDomain";
import { ObservationDetailBody } from "@/features/observations/ObservationDetailBody";

/** The drawer's content on its own page, plus prompt set, model details and the four lens tabs. */
export default function ObservationDetail() {
  const { id = "" } = useParams();
  const [domain, setDomain] = useActiveDomain();
  return (
    <main className="min-h-dvh bg-mist p-6">
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        <Link to={`/command?domain=${domain}`} className="type-body font-bold underline">
          ← Back to command centre
        </Link>
        <Card>
          <ObservationDetailBody observationId={id} domain={domain} extended onDomainChange={setDomain} onChanged={() => {}} />
        </Card>
      </div>
    </main>
  );
}
