import { Card, CardTitle, Caption } from "@/components/ui";
import { STORED_RECORDS_LABEL } from "@/features/ask/AskMappaCard";
import type { AskIntentExample, DomainPack } from "@/lib/schemas";

interface BulletSectionProps {
  testId?: string;
  title: string;
  items: readonly string[];
}

function BulletSection({ testId, title, items }: BulletSectionProps) {
  return (
    <section data-testid={testId} className="flex flex-col gap-2 border-t border-line pt-4">
      <h3 className="type-caption font-bold">{title}</h3>
      {items.length === 0 ? (
        <p className="type-caption text-slate">None listed.</p>
      ) : (
        <ul className="type-body list-disc pl-5">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

interface AskRulesCardProps {
  intents: readonly AskIntentExample[] | null;
  intentsError: string | null;
  pack: DomainPack | null;
  /** Called with the example question when a person clicks an intent. */
  onAsk: (question: string) => void;
}

/** How Ask Mappa AI answers, the questions it understands (click one to ask it), and what the active pack never concludes. */
export function AskRulesCard({ intents, intentsError, pack, onAsk }: AskRulesCardProps) {
  return (
    <Card className="flex flex-col gap-4 border border-line">
      <CardTitle>Ask Mappa AI rules</CardTitle>
      <p className="type-body">
        {STORED_RECORDS_LABEL} Every answer cites the observation ids it used and lists its limits.
      </p>
      <section className="flex flex-col gap-2 border-t border-line pt-4">
        <h3 className="type-caption font-bold">Questions it understands</h3>
        {intentsError && <p className="type-body">The questions could not be loaded: {intentsError}.</p>}
        {intents && (
          <div className="flex flex-wrap gap-2">
            {intents.map(({ intent, example }) => (
              <button
                key={intent}
                type="button"
                onClick={() => onAsk(example)}
                className="flex cursor-pointer flex-col gap-0.5 rounded-sm border border-line bg-mist px-3 py-2 text-left hover:border-navy"
              >
                <span className="type-body font-medium">{example}</span>
                <span className="type-mono text-slate">{intent}</span>
              </button>
            ))}
          </div>
        )}
        <Caption>Click one to ask it on the lenses page.</Caption>
      </section>
      {pack && (
        <>
          <BulletSection testId="pack-never-concludes" title="This pack never concludes" items={pack.cannotConclude} />
          <BulletSection testId="pack-required-inputs" title="A person must supply" items={pack.requiredInputs} />
        </>
      )}
    </Card>
  );
}
