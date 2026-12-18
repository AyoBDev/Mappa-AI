import { cn } from "@/lib/cn";

interface PillTabsProps<T extends string> {
  tabs: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** Pill tabs (radius-pill). Active = navy/paper, inactive = white/navy. */
export function PillTabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
}: PillTabsProps<T>) {
  return (
    <div role="tablist" className={cn("inline-flex gap-2 rounded-pill bg-mist p-1", className)}>
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className={cn(
              "type-body h-9 cursor-pointer rounded-pill px-4 font-semibold transition-colors",
              active ? "bg-navy text-paper" : "bg-transparent text-navy hover:bg-white",
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
