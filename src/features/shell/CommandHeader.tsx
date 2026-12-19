import { NavLink } from "react-router-dom";
import { Layers, Map as MapIcon, Radar, RotateCcw, Video } from "lucide-react";
import { LabelTag } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { AIStatus } from "@/features/vision/useLiveVision";
import type { DomainName, HealthResponse } from "@/lib/schemas";
import { describeHealth } from "./healthChip";

const WORKSPACES = [
  { path: "/command", label: "Live Capture", Icon: Video, exact: true },
  { path: "/command/map", label: "Map & Review", Icon: MapIcon, exact: false },
  { path: "/command/lenses", label: "Domain Lenses & Ask AI", Icon: Layers, exact: false },
] as const;

interface CommandHeaderProps {
  /** Kept in every workspace link, so switching workspace never changes the active domain. */
  domain: DomainName;
  health: HealthResponse | null;
  aiStatus: AIStatus;
  aiReason: string | null;
  showDemoMode: boolean;
}

function HealthChip({ health, aiStatus, aiReason }: Pick<CommandHeaderProps, "health" | "aiStatus" | "aiReason">) {
  const chip = describeHealth(health, aiStatus, aiReason);
  return (
    <div title={chip.tooltip ?? undefined} className="inline-flex items-center gap-2 rounded-pill border border-line bg-mist px-3 py-2">
      <span aria-hidden className={cn("size-2.5 shrink-0 rounded-pill border border-navy", chip.visionOk ? "bg-lime" : "bg-paper")} />
      <span className="type-mono text-navy">{chip.visionText}</span>
      <span aria-hidden className="text-line">
        |
      </span>
      <span className="type-mono text-slate">{chip.networkText}</span>
    </div>
  );
}

/** The shared header of the three workspaces: wordmark, workspace tabs, health chip and Reset demo. */
export function CommandHeader({ domain, health, aiStatus, aiReason, showDemoMode }: CommandHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-line bg-white px-6 py-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <span className="inline-flex size-9 items-center justify-center rounded-sm bg-navy text-lime">
            <Radar aria-hidden className="size-5" strokeWidth={2} />
          </span>
          <span className="type-card-title tracking-tight">Mappa AI</span>
        </div>
        <nav aria-label="Workspaces" className="flex items-center gap-1 rounded-pill border border-line bg-mist p-1">
          {WORKSPACES.map(({ path, label, Icon, exact }) => (
            <NavLink
              key={path}
              to={{ pathname: path, search: `?domain=${domain}` }}
              end={exact}
              className={({ isActive }) =>
                cn(
                  "type-body inline-flex items-center gap-2 rounded-pill px-4 py-2 font-semibold transition-colors duration-100",
                  isActive ? "bg-navy text-paper" : "text-slate hover:text-navy",
                )
              }
            >
              <Icon aria-hidden className="size-4" strokeWidth={2} />
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {showDemoMode && <LabelTag kind="demo_mode" />}
        <HealthChip health={health} aiStatus={aiStatus} aiReason={aiReason} />
        <NavLink
          to="/demo"
          className="type-body inline-flex items-center gap-2 rounded-pill border-2 border-line bg-white px-4 py-2 font-semibold text-navy hover:bg-mist"
        >
          <RotateCcw aria-hidden className="size-4" strokeWidth={2} />
          Reset demo
        </NavLink>
      </div>
    </header>
  );
}
