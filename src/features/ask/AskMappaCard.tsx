import { useState, type FormEvent } from "react";
import { Button, Card, CardTitle, Caption } from "@/components/ui";
import { useDataSource } from "@/lib/DataSourceProvider";
import type { AskResponse, DomainName } from "@/lib/schemas";

/** The five questions the server's intents understand (server/app/ask/intents.py). */
export const SUGGESTED_QUESTIONS = [
  "What has been observed in this session?",
  "Which observations need review?",
  "What do we have by category (road, drainage, water, asset)?",
  "What would an insurer need?",
  "Is the signal good here?",
] as const;

export const STORED_RECORDS_LABEL = "Answers built only from this session's stored records.";

interface AskMappaCardProps {
  domain: DomainName;
  sessionId?: string;
  selectedObservationId?: string;
  onOpenObservation: (id: string) => void;
  className?: string;
}

export function AskMappaCard({ domain, sessionId, selectedObservationId, onOpenObservation, className }: AskMappaCardProps) {
  const source = useDataSource();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<AskResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function ask(question: string) {
    setBusy(true);
    setError(null);
    try {
      setAnswer(await source.ask({ ...(sessionId && { sessionId }), domainPackId: domain, question, ...(selectedObservationId && { selectedObservationId }) }));
    } catch (failure) {
      setAnswer(null);
      setError(failure instanceof Error ? failure.message : "The question failed.");
    } finally {
      setBusy(false);
    }
  }

  async function submitDraft(event: FormEvent) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || busy) return;
    await ask(question);
    setDraft("");
  }

  return (
    <Card className={className}>
      <CardTitle>Ask Mappa</CardTitle>
      <Caption>{STORED_RECORDS_LABEL}</Caption>
      <div className="mt-3 flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((question) => (
          <Button key={question} size="sm" variant="secondary" disabled={busy} onClick={() => ask(question)} className="h-auto min-h-9 py-1 text-left">
            {question}
          </Button>
        ))}
      </div>
      <form onSubmit={submitDraft} className="mt-3 flex items-end gap-2">
        <label className="type-caption flex flex-1 flex-col gap-1 font-bold">
          Ask a question
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            className="type-body h-10 rounded-sm border-2 border-line bg-white px-3 font-medium focus:border-navy"
          />
        </label>
        <Button type="submit" size="sm" disabled={busy || !draft.trim()}>
          Ask
        </Button>
      </form>
      {error && (
        <p role="alert" className="type-caption mt-3 rounded-sm bg-navy p-2 font-bold text-paper">
          {error}
        </p>
      )}
      {answer && (
        <div className="mt-3 flex flex-col gap-2" aria-live="polite">
          <p className="type-body">{answer.answer}</p>
          {answer.observationIds.length > 0 && (
            <p className="type-caption">
              Cited:{" "}
              {answer.observationIds.map((id) => (
                <a
                  key={id}
                  href={`/observations/${encodeURIComponent(id)}`}
                  onClick={(event) => {
                    event.preventDefault();
                    onOpenObservation(id);
                  }}
                  className="mr-2 font-bold underline"
                >
                  {id}
                </a>
              ))}
            </p>
          )}
          {answer.limitations.length > 0 && (
            <ul className="type-caption list-disc pl-5 text-slate">
              {answer.limitations.map((limitation) => (
                <li key={limitation}>{limitation}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}
