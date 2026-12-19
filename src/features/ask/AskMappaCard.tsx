import { Info, Search } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Card, CardTitle, Caption } from "@/components/ui";
import { DOMAIN_TABS } from "@/features/domains/DomainTabs";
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

/** Says how answers are made (CORE section 3): by rules over stored records, never by a language model. */
export const STORED_RECORDS_LABEL = "Answers are built by rules from this session's stored records. No language model.";

const SEARCH_PLACEHOLDER = "Ask about this observation or session";

interface AskMappaCardProps {
  domain: DomainName;
  sessionId?: string;
  selectedObservationId?: string;
  onOpenObservation: (id: string) => void;
  /** A question sent from another screen: asked once, as soon as the card shows. */
  initialQuestion?: string;
  /** Called after the initial question was asked, so the sender can clear it. */
  onInitialQuestionAsked?: () => void;
  className?: string;
}

export function AskMappaCard({ domain, sessionId, selectedObservationId, onOpenObservation, initialQuestion, onInitialQuestionAsked, className }: AskMappaCardProps) {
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

  const askedInitialQuestion = useRef<string | null>(null);
  useEffect(() => {
    if (!initialQuestion || askedInitialQuestion.current === initialQuestion) return;
    askedInitialQuestion.current = initialQuestion;
    void ask(initialQuestion).then(() => onInitialQuestionAsked?.());
    // Only a new initial question triggers this; `ask` reads the props of the render that started it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuestion]);

  async function submitDraft(event: FormEvent) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || busy) return;
    await ask(question);
    setDraft("");
  }

  const packLabel = DOMAIN_TABS.find((tab) => tab.value === domain)?.label ?? domain;
  return (
    <Card className={className}>
      <CardTitle>Ask Mappa AI</CardTitle>
      <Caption>{STORED_RECORDS_LABEL}</Caption>
      <div className="mt-3 flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((question) => (
          <Button key={question} size="sm" variant="secondary" disabled={busy} onClick={() => ask(question)} className="h-auto min-h-9 py-1 text-left">
            {question}
          </Button>
        ))}
      </div>
      <form onSubmit={submitDraft} className="mt-3 flex flex-col gap-3">
        <div className="relative flex items-center">
          <Search aria-hidden strokeWidth={2} className="pointer-events-none absolute left-4 h-5 w-5 text-slate" />
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            aria-label={SEARCH_PLACEHOLDER}
            placeholder={SEARCH_PLACEHOLDER}
            className="type-body h-11 w-full rounded-pill border border-line bg-mist pr-4 pl-11 font-medium focus:border-navy focus:bg-white"
          />
        </div>
        <Button type="submit" disabled={busy || !draft.trim()}>
          Ask
        </Button>
      </form>
      {error && (
        <p role="alert" className="type-caption mt-3 rounded-sm bg-navy p-2 font-bold text-paper">
          Ask Mappa could not answer: {error}
        </p>
      )}
      {answer && (
        <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="type-mono rounded-pill bg-lime px-3 py-1 text-navy">Intent: {answer.intent}</span>
            <span className="type-mono text-slate">Pack: {packLabel}</span>
          </div>
          <p className="type-body">{answer.answer}</p>
          {(answer.observationIds.length > 0 || answer.inferenceIds.length > 0) && (
            <div className="flex flex-wrap gap-2 border-t border-line pt-3">
              {answer.observationIds.map((id) => (
                <a
                  key={id}
                  href={`/command/map?obs=${encodeURIComponent(id)}`}
                  onClick={(event) => {
                    event.preventDefault();
                    onOpenObservation(id);
                  }}
                  className="type-mono rounded-pill border border-line bg-white px-3 py-1 text-navy"
                >
                  {id}
                </a>
              ))}
              {answer.inferenceIds.map((id) => (
                <span key={id} className="type-mono rounded-pill border border-line bg-white px-3 py-1 text-slate">
                  {id}
                </span>
              ))}
            </div>
          )}
          {answer.limitations.length > 0 && (
            <section className="flex flex-col gap-1">
              <h3 className="type-caption flex items-center gap-2 font-bold">
                <Info aria-hidden strokeWidth={2} className="h-4 w-4 text-navy" />
                Limitations
              </h3>
              <ul className="type-caption list-disc pl-5 text-slate">
                {answer.limitations.map((limitation) => (
                  <li key={limitation}>{limitation}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Card>
  );
}
