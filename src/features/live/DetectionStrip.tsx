import { cn } from "@/lib/cn";
import { WHOLE_FRAME } from "@/features/vision/AIViewPanel";
import type { Detection } from "@/lib/schemas";
import { buildDetectionStrip } from "./stripItems";

const SELECTED_TEXT = "Selected for evidence";

function StripButton({ selected, onClick, title, detail }: { selected: boolean; onClick: () => void; title: string; detail: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "flex min-w-40 flex-col items-start rounded-sm border px-3 py-2 text-left transition-colors duration-100",
        selected ? "border-navy bg-lime text-navy" : "border-transparent bg-mist text-navy hover:border-navy",
      )}
    >
      <span className="type-body font-bold">{title}</span>
      <span className="type-mono">{detail}</span>
      {selected && <span className="type-caption font-bold">{SELECTED_TEXT}</span>}
    </button>
  );
}

interface DetectionStripProps {
  detections: readonly Detection[];
  /** A detection id, or WHOLE_FRAME. */
  selectedId: string;
  onSelect: (id: string) => void;
}

/**
 * One flat item per detection on the analysed frame (no cards in cards), best score first.
 * Only what the model returned is listed: no descriptions are invented.
 */
export function DetectionStrip({ detections, selectedId, onSelect }: DetectionStripProps) {
  const { items, hiddenCount } = buildDetectionStrip(detections);
  return (
    <ul aria-label="Detections on the analysed frame" className="flex flex-wrap items-stretch gap-2">
      <li>
        <StripButton
          selected={selectedId === WHOLE_FRAME}
          onClick={() => onSelect(WHOLE_FRAME)}
          title="Whole frame"
          detail="The full analysed frame"
        />
      </li>
      {items.map((item) => (
        <li key={item.id}>
          <StripButton
            selected={selectedId === item.id}
            onClick={() => onSelect(item.id)}
            title={item.label}
            detail={`${item.name} · ${item.scoreText}`}
          />
        </li>
      ))}
      {hiddenCount > 0 && (
        <li className="type-caption self-center font-bold text-slate">+{hiddenCount} more</li>
      )}
    </ul>
  );
}
