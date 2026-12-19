import { useId } from "react";
import { Card } from "@/components/ui";
import type { DomainPack, PromptSpec } from "@/lib/schemas";
import type { AsyncState } from "@/lib/useAsync";
import { matchWordsText } from "./packRules";

const UNMATCHED_NOTE =
  'Anything the model returns that matches no prompt is shown as "<words> (unclassified)", and a mix of prompts as "mixed: … (unclassified)". It is never upgraded to a class.';

/** The same lime chip the video stage uses for a detection label. */
function LabelChip({ children }: { children: string }) {
  return <span className="type-mono inline-block bg-lime px-1.5 py-0.5 text-navy">{children}</span>;
}

interface PromptTableProps {
  titleId: string;
  prompts: readonly PromptSpec[];
}

function PromptTable({ titleId, prompts }: PromptTableProps) {
  return (
    <table aria-labelledby={titleId} className="w-full table-fixed border-collapse text-left">
      <thead>
        <tr className="type-caption border-b border-line text-slate">
          <th className="w-[21%] py-2 pr-3 font-bold">Looks for (prompt)</th>
          <th className="w-[27%] py-2 pr-3 font-bold">Shown as</th>
          <th className="w-[18%] py-2 pr-3 font-bold">Matches words</th>
          <th className="w-[34%] py-2 font-bold">Class key</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {prompts.map((prompt) => (
          <tr key={`${prompt.phrase}:${prompt.classKey}`} className="align-top">
            <td className="type-body py-2 pr-3 break-words">{prompt.phrase}</td>
            <td className="py-2 pr-3 break-words">
              <LabelChip>{prompt.label}</LabelChip>
            </td>
            <td className="type-body py-2 pr-3 break-words text-slate">{matchWordsText(prompt)}</td>
            <td className="type-mono py-2 break-words text-slate">{prompt.classKey}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface ClassRulesCardProps {
  pack: AsyncState<DomainPack>;
  roadUsers: readonly PromptSpec[] | null;
  /** The thresholds line, or the reason the rules could not be read. */
  thresholdsText: string | null;
  rulesError: string | null;
}

/** What the active pack asks the model to look for, the road users every pack shares, and the global thresholds. */
export function ClassRulesCard({ pack, roadUsers, thresholdsText, rulesError }: ClassRulesCardProps) {
  const packTitleId = useId();
  const roadUsersTitleId = useId();
  return (
    <Card className="flex flex-col gap-6 border border-line">
      <section className="flex flex-col gap-3">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 id={packTitleId} className="type-card-title">
            {pack.data ? `${pack.data.name}: what the model looks for` : "What the model looks for"}
          </h2>
          {pack.data && (
            <span data-testid="class-rules-version" className="type-mono rounded-pill border border-line bg-mist px-3 py-1">
              v{pack.data.version}
            </span>
          )}
        </header>
        {pack.error && <p className="type-body">The pack could not be loaded: {pack.error.message}.</p>}
        {!pack.error && !pack.data && <p className="type-body text-slate">Loading the pack…</p>}
        {pack.data && <PromptTable titleId={packTitleId} prompts={pack.data.prompts} />}
      </section>
      {roadUsers && (
        <section className="flex flex-col gap-3 border-t border-line pt-4">
          <h3 id={roadUsersTitleId} className="type-card-title">
            Road users (every pack)
          </h3>
          <PromptTable titleId={roadUsersTitleId} prompts={roadUsers} />
        </section>
      )}
      <section className="flex flex-col gap-2 border-t border-line pt-4">
        {thresholdsText && <p className="type-mono">{thresholdsText}</p>}
        {rulesError && <p className="type-body">The model rules could not be loaded: {rulesError}.</p>}
        <p className="type-caption text-slate">{UNMATCHED_NOTE}</p>
      </section>
    </Card>
  );
}
