import { useState } from "react";
import { cn } from "@/lib/cn";
import type { DomainName, DomainView } from "@/lib/schemas";
import { DOMAIN_TABS } from "./DomainTabs";
import { DOMAIN_ICONS } from "./domainIcons";

export const MAX_VISIBLE_ACTIONS = 3;

export type LensState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; view: DomainView };

interface LensCardProps {
  domain: DomainName;
  state: LensState;
  /** The active domain's card is the lime hero card. */
  active: boolean;
  /** A rejected observation shows every lens dimmed. */
  dimmed: boolean;
  onSelect: (domain: DomainName) => void;
}

function domainLabel(domain: DomainName): string {
  return DOMAIN_TABS.find((tab) => tab.value === domain)?.label ?? domain;
}

function BulletList({ title, items }: { title: string; items: readonly string[] }) {
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-1">
      <h4 className="type-caption font-bold">{title}</h4>
      <ul className="type-caption list-disc pl-5">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

function LensBody({ view }: { view: DomainView }) {
  const [open, setOpen] = useState(false);
  const shown = view.workflowActions.slice(0, MAX_VISIBLE_ACTIONS);
  const hidden = view.workflowActions.length - shown.length;
  return (
    <>
      <h3 className="type-card-title">{view.workflowItem}</h3>
      <p className="type-body">{view.relevance}</p>
      {shown.length > 0 && (
        <section className="flex flex-col gap-1">
          <h4 className="type-caption font-bold">Next steps for a person</h4>
          <ul className="type-body list-disc pl-5">
            {shown.map((action) => (
              <li key={action}>{action}</li>
            ))}
          </ul>
          {hidden > 0 && <p className="type-caption font-bold">+{hidden} more</p>}
        </section>
      )}
      {open && (
        <div className="flex flex-col gap-2">
          <BulletList title="Required inputs" items={view.requiredInputs} />
          <BulletList title="Can conclude" items={view.canConclude} />
        </div>
      )}
      <div className="type-mono mt-auto flex items-center justify-between gap-3 border-t border-line pt-3">
        <span>Pack {view.packVersion}</span>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="cursor-pointer font-bold underline">
          {open ? "Hide details" : "Show details"}
        </button>
      </div>
    </>
  );
}

/** One domain's reading of the observation. Every word comes from that domain's view; nothing is made up here. */
export function LensCard({ domain, state, active, dimmed, onSelect }: LensCardProps) {
  const Icon = DOMAIN_ICONS[domain];
  const label = domainLabel(domain);
  return (
    <article
      data-testid={`lens-card-${domain}`}
      data-dimmed={dimmed}
      className={cn(
        "flex flex-col gap-3 rounded-card border p-6",
        active ? "border-navy bg-lime text-navy" : "border-line bg-white text-navy",
        dimmed && "opacity-60",
      )}
    >
      <button
        type="button"
        aria-pressed={active}
        aria-label={`Show ${label} lens`}
        onClick={() => onSelect(domain)}
        className="flex cursor-pointer items-center justify-between gap-3 text-left"
      >
        <span className={cn("type-caption rounded-pill px-3 py-1 font-bold", active ? "bg-navy text-lime" : "bg-mist text-navy")}>{label}</span>
        <Icon aria-hidden strokeWidth={2} className="h-6 w-6 text-navy" />
      </button>
      {state.status === "loading" && <p className="type-caption">Loading lens…</p>}
      {state.status === "error" && (
        <p role="alert" className="type-caption rounded-sm bg-navy p-2 font-bold text-paper">
          {state.message}
        </p>
      )}
      {state.status === "ready" && <LensBody view={state.view} />}
    </article>
  );
}
