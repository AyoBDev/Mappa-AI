import { Caption } from "@/components/ui";
import { useDataSource } from "@/lib/DataSourceProvider";
import type { DomainName } from "@/lib/schemas";
import { useAsync } from "@/lib/useAsync";

interface DomainLensPanelProps {
  observationId: string;
  domain: DomainName;
}

function Section({ title, items }: { title: string; items: readonly string[] }) {
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-1">
      <h4 className="type-card-title">{title}</h4>
      <ul className="type-body list-disc pl-5">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

/** The same observation seen through one domain lens. Computed by the server, read-only. */
export function DomainLensPanel({ observationId, domain }: DomainLensPanelProps) {
  const source = useDataSource();
  const { data: view, error } = useAsync(() => source.getDomainView(observationId, domain), [source, observationId, domain]);

  if (error) {
    return (
      <p role="alert" className="type-caption rounded-sm bg-navy p-2 font-bold text-paper">
        {error.message}
      </p>
    );
  }
  if (!view) return <Caption>Loading lens…</Caption>;

  return (
    <div className="flex flex-col gap-3">
      <p className="type-caption text-slate">
        Observation <span className="font-bold text-navy">{view.observationId}</span> · pack v{view.packVersion}
      </p>
      <p className="type-body">{view.relevance}</p>
      <section className="flex flex-col gap-1">
        <h4 className="type-card-title">Workflow item</h4>
        <p className="type-body">{view.workflowItem}</p>
      </section>
      <Section title="Suggested actions" items={view.workflowActions} />
      <Section title="Required inputs" items={view.requiredInputs} />
      <Section title="Can conclude" items={view.canConclude} />
      <Section title="Cannot conclude" items={view.cannotConclude} />
      <Caption>This lens is read-only. It does not change the observation or its review state.</Caption>
    </div>
  );
}
