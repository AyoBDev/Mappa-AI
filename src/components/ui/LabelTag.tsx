import { Crosshatch } from "@/components/brand";
import { cn } from "@/lib/cn";

/** Sticker-style navy tag with a crosshatch corner. Wording comes from CORE sections 2 and 8. */
export type LabelKind =
  | "synthetic"
  | "manual_location"
  | "fallback_relay"
  | "prerecorded"
  | "recorded_session"
  | "demo_mode";

const TEXT: Record<LabelKind, string> = {
  synthetic: "DEMO / SYNTHETIC",
  manual_location: "MANUAL LOCATION",
  fallback_relay: "DEMO FALLBACK: FRAME RELAY",
  prerecorded: "PRERECORDED DEMO CLIP",
  recorded_session: "RECORDED SESSION · NOT LIVE",
  demo_mode: "DEMO MODE",
};

interface LabelTagProps {
  kind: LabelKind;
  className?: string;
}

export function LabelTag({ kind, className }: LabelTagProps) {
  return (
    <span
      className={cn(
        "type-caption relative inline-flex h-7 items-center overflow-hidden rounded-sm bg-navy px-3 pr-8 font-bold whitespace-nowrap text-paper",
        className,
      )}
    >
      <Crosshatch aria-hidden className="absolute -top-1 -right-1 h-9 w-9 opacity-40" />
      <span className="relative">{TEXT[kind]}</span>
    </span>
  );
}
