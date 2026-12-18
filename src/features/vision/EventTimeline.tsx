import { useState } from "react";
import { Button, Caption, Card, CardTitle } from "@/components/ui";
import type { TimelineEvent } from "./useLiveVision";

export const MAX_TIMELINE_ROWS = 50;
const SCORE_DECIMALS = 2;

interface TimelineRow {
  event: TimelineEvent;
  /** How many consecutive events had this label. */
  count: number;
}

/** Events are newest first. Consecutive events with the same label become one row (the newest one). */
function collapseConsecutiveLabels(events: TimelineEvent[]): TimelineRow[] {
  const rows: TimelineRow[] = [];
  for (const event of events) {
    const last = rows[rows.length - 1];
    if (last && last.event.label === event.label) last.count += 1;
    else rows.push({ event, count: 1 });
  }
  return rows;
}

function formatTime(isoTimestamp: string): string {
  return new Date(isoTimestamp).toLocaleTimeString([], { hour12: false });
}

function Row({ row, onCapture }: { row: TimelineRow; onCapture?: (event: TimelineEvent) => void }) {
  const { event, count } = row;
  return (
    <li className="flex items-center justify-between gap-3 border-t border-line py-2 first:border-t-0">
      <div className="min-w-0">
        <p className="type-body truncate font-bold">
          {event.label}
          {count > 1 && <span> ×{count}</span>}
        </p>
        <Caption>
          model score {event.score.toFixed(SCORE_DECIMALS)} · {formatTime(event.frameTimestamp)} ·{" "}
          Location {event.hasLocation ? "yes" : "no"} · {event.modelName}
        </Caption>
      </div>
      <Button size="sm" disabled={!onCapture} onClick={() => onCapture?.(event)}>
        Capture
      </Button>
    </li>
  );
}

interface EventTimelineProps {
  events: TimelineEvent[];
  onCapture?: (event: TimelineEvent) => void;
  /** Show only this many rows until "Show all" is pressed. Without it every row is shown. */
  collapsedRows?: number;
}

/** What the model found, newest first. Only things the model returned appear here. */
export function EventTimeline({ events, onCapture, collapsedRows }: EventTimelineProps) {
  const [expanded, setExpanded] = useState(false);
  const allRows = collapseConsecutiveLabels(events).slice(0, MAX_TIMELINE_ROWS);
  const canCollapse = collapsedRows !== undefined && allRows.length > collapsedRows;
  const rows = canCollapse && !expanded ? allRows.slice(0, collapsedRows) : allRows;
  return (
    <Card role="region" aria-label="Event timeline">
      <CardTitle>Event timeline</CardTitle>
      {rows.length === 0 ? (
        <Caption>No events yet.</Caption>
      ) : (
        <ul className="mt-2 flex max-h-72 flex-col overflow-y-auto">
          {rows.map((row) => (
            <Row key={row.event.id} row={row} onCapture={onCapture} />
          ))}
        </ul>
      )}
      {canCollapse && (
        <Button variant="ghost" size="sm" className="mt-2" onClick={() => setExpanded((current) => !current)}>
          {expanded ? "Show fewer" : `Show all (${allRows.length})`}
        </Button>
      )}
    </Card>
  );
}
