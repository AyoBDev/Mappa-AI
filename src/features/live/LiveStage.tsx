import { useEffect, useState } from "react";
import { Radar } from "lucide-react";
import { Button, StatusPill, type StatusState } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { Detection } from "@/lib/schemas";
import { mapBBoxToCanvas, type CanvasBox } from "@/features/vision/bboxMapping";
import { useElementSize } from "@/features/vision/useElementSize";
import type { AnalysedFrame } from "@/features/vision/useLiveVision";

const NO_DETECTIONS_MESSAGE = "No supported detections on this analysed frame";
const WAITING_MESSAGE = "Waiting for the first analysed frame…";
const MS_PER_SECOND = 1_000;
const SCORE_DECIMALS = 2;
const AGE_DECIMALS = 1;
const INFERENCE_ID_CHARS = 8;
const VIDEO_CLASS = "size-full object-contain";

type StageView = "ai" | "live";

function scoreText(detection: Detection): string {
  return detection.score.toFixed(SCORE_DECIMALS);
}

/** "inf-8821abcd-…" becomes "INF-8821ABCD": enough to tell analysed frames apart. */
function shortInferenceId(inferenceId: string): string {
  return `INF-${inferenceId.replace(/^inf[-_]/i, "").slice(0, INFERENCE_ID_CHARS).toUpperCase()}`;
}

function boxFor(detection: Detection, frame: AnalysedFrame, width: number, height: number): CanvasBox | null {
  try {
    return mapBBoxToCanvas(detection.bbox, frame.width, frame.height, width, height);
  } catch {
    return null; // a box the frame cannot contain is never drawn
  }
}

/** Puts the one `<video>` (or canvas) element inside whichever slot is showing it now. */
function useMountedElement(element: HTMLVideoElement | HTMLCanvasElement | null, slot: HTMLElement | null): void {
  useEffect(() => {
    if (!element || !slot) return;
    element.className = VIDEO_CLASS;
    slot.replaceChildren(element);
    return () => element.remove();
  }, [element, slot]);
}

function DetectionBox({ detection, box, selected, onSelect }: { detection: Detection; box: CanvasBox; selected: boolean; onSelect: (id: string) => void }) {
  return (
    <button
      type="button"
      aria-label={`${detection.classKey}, model score ${scoreText(detection)}`}
      aria-pressed={selected}
      onClick={() => onSelect(detection.detectionId)}
      style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
      // 3 px stroke inside a 1 px navy outer stroke, so a lime or paper box reads on any frame (CORE section 8).
      className={cn(
        "absolute cursor-pointer border-[3px] shadow-[0_0_0_1px_var(--color-navy)]",
        selected ? "border-lime bg-lime/25" : "border-paper bg-navy/10 hover:border-lime",
      )}
    >
      <span
        className={cn(
          "type-mono absolute -top-[26px] left-[-3px] whitespace-nowrap px-1.5 py-0.5",
          selected ? "bg-lime text-navy" : "bg-navy text-paper",
        )}
      >
        {detection.classKey} · {scoreText(detection)}
      </span>
    </button>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="type-mono rounded-pill bg-navy/90 px-3 py-1 text-paper">{children}</span>;
}

interface LiveStageProps {
  /** The analysed frame to show, or null before the first one. */
  frame: AnalysedFrame | null;
  held: boolean;
  /** A detection id or WHOLE_FRAME. */
  selectedId: string;
  onSelect: (detectionId: string) => void;
  onResume: () => void;
  videoElement: HTMLVideoElement | HTMLCanvasElement | null;
  streamPill: StatusState;
  /** The real pairing code, or null when it is not known (never invented). */
  sessionCode: string | null;
  deviceName: string;
  nowMs: number;
}

/**
 * The large 16:9 stage. Boxes are only ever drawn on the frame the model analysed, never on live
 * video (CORE section 3), so the live video is a small inset unless the operator swaps them.
 */
export function LiveStage({ frame, held, selectedId, onSelect, onResume, videoElement, streamPill, sessionCode, deviceName, nowMs }: LiveStageProps) {
  const [view, setView] = useState<StageView>("ai");
  const [stageRef, { width, height }] = useElementSize();
  const [stageSlot, setStageSlot] = useState<HTMLElement | null>(null);
  const [insetSlot, setInsetSlot] = useState<HTMLElement | null>(null);

  const videoOnStage = frame === null || view === "live";
  useMountedElement(videoElement, videoOnStage ? stageSlot : insetSlot);

  const detections = frame?.result.detections ?? [];
  const ageSeconds = frame ? Math.max(0, nowMs - frame.analysedAt) / MS_PER_SECOND : 0;

  return (
    <div className="relative aspect-video max-h-[62vh] w-full overflow-hidden rounded-sm border border-line bg-navy-deep">
      <div ref={stageRef} data-testid="live-stage" className="relative size-full">
        {videoOnStage ? (
          <div ref={setStageSlot} className="absolute inset-0" />
        ) : (
          frame && (
            <>
              <img src={frame.objectUrl} alt="Analysed frame" className="size-full object-contain" />
              {detections.map((detection) => {
                const box = boxFor(detection, frame, width, height);
                return box ? <DetectionBox key={detection.detectionId} detection={detection} box={box} selected={selectedId === detection.detectionId} onSelect={onSelect} /> : null;
              })}
            </>
          )
        )}
      </div>

      <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
        <Chip>{sessionCode ? `SESSION ${sessionCode} · ${deviceName}` : `SESSION · ${deviceName}`}</Chip>
        {frame && (
          <Chip>
            {shortInferenceId(frame.result.inferenceId)} · {frame.result.inferenceMs} ms · analysed {ageSeconds.toFixed(AGE_DECIMALS)} s ago
          </Chip>
        )}
      </div>

      {frame === null && (
        <p className="type-body absolute inset-x-0 bottom-3 text-center font-bold text-paper">
          <span className="rounded-pill bg-navy/90 px-4 py-1">{WAITING_MESSAGE}</span>
        </p>
      )}

      {frame && (
        <div role="group" aria-label="Stage shows" className="absolute top-3 right-3 flex rounded-pill bg-navy/90 p-0.5">
          {(["ai", "live"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={view === option}
              onClick={() => setView(option)}
              className={cn("type-caption rounded-pill px-3 py-1 font-bold", view === option ? "bg-lime text-navy" : "text-paper")}
            >
              {option === "ai" ? "AI frame" : "Live video"}
            </button>
          ))}
        </div>
      )}

      {frame && detections.length === 0 && view === "ai" && (
        <p className="type-body absolute inset-x-0 bottom-3 left-3 w-fit rounded-pill bg-navy/90 px-4 py-1 font-bold text-paper">{NO_DETECTIONS_MESSAGE}</p>
      )}

      {held && (
        <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-pill bg-navy/90 py-1 pr-1 pl-4">
          <span className="type-caption font-bold text-paper">Holding this frame so you can save it</span>
          <Button size="sm" variant="accent" onClick={onResume}>
            Resume live analysis
          </Button>
        </div>
      )}

      {frame && (
        <div data-testid="live-inset" className="absolute right-3 bottom-3 aspect-video w-[28%] overflow-hidden rounded-sm border-2 border-paper bg-navy">
          {videoOnStage ? (
            <img src={frame.objectUrl} alt="Analysed frame" className="size-full object-contain" />
          ) : (
            <div ref={setInsetSlot} className="absolute inset-0" />
          )}
          <StatusPill state={streamPill} channel="Live video" className="absolute top-1 left-1" />
        </div>
      )}
      {!frame && <Radar aria-hidden className="pointer-events-none absolute right-4 bottom-4 size-6 text-paper/40" />}
    </div>
  );
}
