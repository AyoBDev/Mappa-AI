import { cn } from "@/lib/cn";
import { WHOLE_FRAME } from "@/features/vision/AIViewPanel";
import type { Detection } from "@/lib/schemas";
import { buildDetectionStrip } from "./stripItems";

const SELECTED_TEXT = "Selected for evidence";

function StripButton({ selected, onClick, title, detail, score }: { selected: boolean; onClick: () => void; title: string; detail: string; score?: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "flex h-full w-full items-start justify-between gap-3 rounded-card border px-4 py-3 text-left transition-colors duration-100",
        selected ? "border-navy bg-lime text-navy" : "border-line bg-mist text-navy hover:border-navy",
      )}
    >
      <span className="flex min-w-0 flex-col">
        <span className="type-body font-bold break-words">{title}</span>
        <span className="type-mono break-words">{detail}</span>
        {selected && <span className="type-caption font-bold">{SELECTED_TEXT}</span>}
      </span>
      {score && <span className="type-mono shrink-0 font-bold">{score}</span>}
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
    <ul aria-label="Detections on the analysed frame" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
            title={item.classKey}
            detail={`${item.name} · ${item.label}`}
            score={item.scoreText}
          />
        </li>
      ))}
      {hiddenCount > 0 && (
        <li className="type-caption self-center font-bold text-slate">+{hiddenCount} more</li>
      )}
    </ul>
  );
}
