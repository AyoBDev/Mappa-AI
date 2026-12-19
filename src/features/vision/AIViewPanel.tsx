import { Button, Caption, Card, CardTitle } from "@/components/ui";
import type { Detection } from "@/lib/schemas";
import { mapBBoxToCanvas, type CanvasBox } from "./bboxMapping";
import { AIStatusPill } from "./AIStatusPill";
import { useElementSize } from "./useElementSize";
import type { AIStatus, AnalysedFrame } from "./useLiveVision";

/** Selecting this means "the whole frame", not one detection. */
export const WHOLE_FRAME = "whole-frame";

const NO_DETECTIONS_MESSAGE = "No supported detections on this analysed frame";
const NOTHING_ANALYSED_MESSAGE = "Nothing is analysed until a video stream is running.";
const SCORE_DECIMALS = 2;
const MS_PER_SECOND = 1000;
const AGE_DECIMALS = 1;

function scoreText(detection: Detection): string {
  return detection.score.toFixed(SCORE_DECIMALS);
}

function boxFor(detection: Detection, frame: AnalysedFrame, width: number, height: number): CanvasBox | null {
  try {
    return mapBBoxToCanvas(detection.bbox, frame.width, frame.height, width, height);
  } catch {
    return null; // a box the frame cannot contain is not drawn
  }
}

function caption(frame: AnalysedFrame, nowMs: number): string {
  const ageSeconds = Math.max(0, nowMs - frame.analysedAt) / MS_PER_SECOND;
  const { result } = frame;
  return `Analysed ${ageSeconds.toFixed(AGE_DECIMALS)} s ago · ${result.inferenceMs} ms · ${result.model.name} · ${result.computeDevice}`;
}

function DetectionBox({ detection, box, selected, onSelect }: {
  detection: Detection;
  box: CanvasBox;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      type="button"
      aria-label={`${detection.label}, model score ${scoreText(detection)}`}
      aria-pressed={selected}
      onClick={() => onSelect(detection.detectionId)}
      style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
      // 3 px lime stroke inside a 1 px navy outer stroke (CORE section 8).
      className={`absolute cursor-pointer border-[3px] border-lime shadow-[0_0_0_1px_var(--color-navy)] ${selected ? "bg-lime/25" : ""}`}
    >
      <span className="type-caption absolute -top-6 left-[-3px] whitespace-nowrap bg-navy px-1.5 font-bold text-lime">
        {detection.label} · {scoreText(detection)}
      </span>
    </button>
  );
}

function lookingForText(promptPhrases: string[], roadUserPhrases: readonly string[]): string {
  const packPart = `Looking for: ${promptPhrases.join(", ")}`;
  return roadUserPhrases.length > 0 ? `${packPart} · Road users: ${roadUserPhrases.join(", ")}` : packPart;
}

interface AIViewPanelProps {
  frame: AnalysedFrame | null;
  status: AIStatus;
  reason: string | null;
  /** What the active pack asks the model to look for. */
  promptPhrases: string[];
  /** The people and vehicle types asked for in every domain. */
  roadUserPhrases?: readonly string[];
  nowMs: number;
  /** A detection id, WHOLE_FRAME, or null. */
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Saves the selected detection (or the whole frame) as an observation. */
  onCapture?: () => void;
  onRetry: () => void;
}

/** The frame the model analysed, with the boxes it returned. Never boxes over the live video. */
export function AIViewPanel({ frame, status, reason, promptPhrases, roadUserPhrases = [], nowMs, selectedId, onSelect, onCapture, onRetry }: AIViewPanelProps) {
  const [stageRef, { width, height }] = useElementSize();
  const showFrame = frame !== null && status !== "not_configured";
  const detections = showFrame ? frame.result.detections : [];

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <CardTitle>AI view</CardTitle>
        <AIStatusPill status={status} reason={reason} onRetry={onRetry} />
      </div>
      {showFrame ? (
        <>
          <div ref={stageRef} className="relative aspect-video max-h-[34vh] w-full rounded-card bg-navy">
            <img src={frame.objectUrl} alt="Analysed frame" className="size-full rounded-card object-contain" />
            {detections.map((detection) => {
              const box = boxFor(detection, frame, width, height);
              return box ? (
                <DetectionBox
                  key={detection.detectionId}
                  detection={detection}
                  box={box}
                  selected={selectedId === detection.detectionId}
                  onSelect={onSelect}
                />
              ) : null;
            })}
          </div>
          <Caption>{caption(frame, nowMs)}</Caption>
          {detections.length === 0 && <p className="type-body font-bold">{NO_DETECTIONS_MESSAGE}</p>}
        </>
      ) : (
        <Caption>{NOTHING_ANALYSED_MESSAGE}</Caption>
      )}
      {promptPhrases.length > 0 && <Caption>{lookingForText(promptPhrases, roadUserPhrases)}</Caption>}
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" disabled={!showFrame} onClick={() => onSelect(WHOLE_FRAME)}>
          Select whole frame
        </Button>
        <Button size="sm" variant="accent" disabled={!showFrame || selectedId === null || !onCapture} onClick={onCapture}>
          Capture
        </Button>
      </div>
    </Card>
  );
}
