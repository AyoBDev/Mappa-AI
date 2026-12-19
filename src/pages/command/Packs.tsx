import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { LinkButton } from "@/components/ui";
import { pendingQuestionState } from "@/features/ask/pendingQuestion";
import { AskRulesCard } from "@/features/packs/AskRulesCard";
import { ClassRulesCard } from "@/features/packs/ClassRulesCard";
import { PackCards } from "@/features/packs/PackCards";
import { describeThresholds } from "@/features/packs/packRules";
import { useDataSource } from "@/lib/DataSourceProvider";
import { useAsync } from "@/lib/useAsync";
import { usePageTitle } from "@/lib/usePageTitle";
import { LENSES_PATH } from "./paths";
import { useCommandContext } from "./useCommandContext";

/**
 * Domain packs and class rules: what each pack asks the model to look for and what it never concludes.
 * Every version, count, threshold and model name is read from the server; none is written here.
 */
export default function Packs() {
  usePageTitle("Domain Packs & Class Rules");
  const { domain, setDomain } = useCommandContext();
  const source = useDataSource();
  const navigate = useNavigate();

  const summaries = useAsync(() => source.listDomainPacks(), [source]);
  const pack = useAsync(() => source.getDomainPack(domain), [source, domain]);
  const rules = useAsync(() => source.getVisionRules(), [source]);
  const intents = useAsync(() => source.listAskIntents(), [source]);

  function askOnLensesPage(question: string) {
    navigate({ pathname: LENSES_PATH, search: `?domain=${domain}` }, { state: pendingQuestionState(question) });
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="type-greeting">Domain packs and class rules</h1>
            <p className="type-caption text-slate">What each pack asks the model to look for, and what it never concludes.</p>
          </div>
          <LinkButton to={{ pathname: LENSES_PATH, search: `?domain=${domain}` }}>
            <ArrowLeft aria-hidden strokeWidth={2} className="size-4" />
            Back to Domain Lenses
          </LinkButton>
        </div>
        {summaries.error && <p className="type-body">The packs could not be loaded: {summaries.error.message}.</p>}
        {summaries.data && <PackCards packs={summaries.data} active={domain} onSelect={setDomain} />}
      </section>
      <section className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <ClassRulesCard
            pack={pack}
            roadUsers={rules.data?.roadUsers ?? null}
            thresholdsText={rules.data ? describeThresholds(rules.data) : null}
            rulesError={rules.error?.message ?? null}
          />
        </div>
        <aside aria-label="Ask Mappa AI rules" className="lg:col-span-4">
          <AskRulesCard intents={intents.data} intentsError={intents.error?.message ?? null} pack={pack.data} onAsk={askOnLensesPage} />
        </aside>
      </section>
    </div>
  );
}
