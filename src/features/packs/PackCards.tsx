import { DOMAIN_ICONS } from "@/features/domains/domainIcons";
import { cn } from "@/lib/cn";
import { DOMAIN_NAMES, type DomainName, type DomainPackSummary } from "@/lib/schemas";

interface PackCardsProps {
  packs: readonly DomainPackSummary[];
  active: DomainName;
  onSelect: (domain: DomainName) => void;
}

function isDomainName(id: string): id is DomainName {
  return (DOMAIN_NAMES as readonly string[]).includes(id);
}

/** The packs in the order of the lens cards, whatever order the server lists them in. */
function knownPacksInOrder(packs: readonly DomainPackSummary[]): (DomainPackSummary & { id: DomainName })[] {
  return DOMAIN_NAMES.flatMap((name) => packs.filter((pack): pack is DomainPackSummary & { id: DomainName } => pack.id === name && isDomainName(pack.id)));
}

/** One card per pack, four across. The active pack is the lime hero card; clicking any card makes it active everywhere. */
export function PackCards({ packs, active, onSelect }: PackCardsProps) {
  return (
    <div className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {knownPacksInOrder(packs).map((pack) => {
        const Icon = DOMAIN_ICONS[pack.id];
        const isActive = pack.id === active;
        return (
          <button
            key={pack.id}
            type="button"
            data-testid={`pack-card-${pack.id}`}
            aria-pressed={isActive}
            onClick={() => onSelect(pack.id)}
            className={cn(
              "flex cursor-pointer flex-col justify-between gap-3 rounded-card border p-6 text-left",
              isActive ? "border-navy bg-lime text-navy" : "border-line bg-white text-navy hover:border-navy",
            )}
          >
            <span className="flex items-center justify-between gap-2">
              <span className={cn("type-caption rounded-pill px-3 py-1 font-bold", isActive ? "bg-navy text-lime" : "bg-mist text-slate")}>
                {isActive ? "Active pack" : "Available"}
              </span>
              <Icon aria-hidden strokeWidth={2} className="size-5 text-navy" />
            </span>
            <span className="flex flex-col gap-1">
              <span className="type-card-title">{pack.name}</span>
              <span className="type-mono tabular-nums">
                v{pack.version} · {pack.promptCount} prompts
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
