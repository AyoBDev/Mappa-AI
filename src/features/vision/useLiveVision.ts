import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { config } from "@/config";
import type { VideoSource } from "@/features/stream/videoSource";
import { ApiError, getHealth } from "@/lib/api";
import type { HealthResponse, InferenceResult } from "@/lib/schemas";
import { createFrameSampler, type EncodedFrame, type FrameSampler, type FrameElement, type SampledResult } from "./frameSampler";
import { inferFrame, type InferRequest } from "./inferClient";

export type AIStatus = "loading" | "ready" | "offline" | "error" | "not_configured";

/** The frame the model actually looked at: the only picture boxes are ever drawn on. */
export interface AnalysedFrame {
  blob: Blob;
  objectUrl: string;
  width: number;
  height: number;
  result: InferenceResult;
  /** `nowMs()` when the answer arrived. */
  analysedAt: number;
}

export interface TimelineEvent {
  id: string;
  inferenceId: string;
  detectionId: string;
  label: string;
  score: number;
  frameTimestamp: string;
  hasLocation: boolean;
  modelName: string;
  /** The exact frame this detection came from, kept so the event can still be captured later. */
  frameBlob: Blob;
}

export interface LiveVisionDeps {
  inferFrame: (blob: Blob, request: InferRequest) => Promise<InferenceResult | "busy">;
  getHealth: () => Promise<HealthResponse>;
  encodeFrame?: (element: FrameElement, maxSidePx: number) => Promise<EncodedFrame | null>;
  createObjectUrl: (blob: Blob) => string;
  revokeObjectUrl: (url: string) => void;
  nowMs: () => number;
  intervalMs: number;
  maxSidePx: number;
  healthIntervalMs: number;
}

export interface LiveVisionOptions {
  source: VideoSource | null;
  /** True only while video frames are really arriving, so a frozen picture is never analysed. */
  enabled: boolean;
  domainPackId: string;
  captureSessionId: string | null;
  /** Whether the phone has a GPS position right now (shown on each timeline event). */
  hasLocation: boolean;
  deps?: Partial<LiveVisionDeps>;
}

export interface LiveVision {
  status: AIStatus;
  /** Why the model is offline, when the server said. */
  reason: string | null;
  /** The server's last health report; null when it has not answered (never a stale one). */
  health: HealthResponse | null;
  frame: AnalysedFrame | null;
  latencyMs: number | null;
  /** Newest first. */
  events: TimelineEvent[];
  retry: () => void;
  /** Analyses a frame now instead of at the next interval. Does nothing when no video is flowing. */
  analyseNow: () => void;
}

export const MAX_TIMELINE_EVENTS = 50;
export const HEALTH_POLL_INTERVAL_MS = 5_000;

const MODEL_LOADING_CODE = "model_loading";

const defaultDeps: LiveVisionDeps = {
  inferFrame: (blob, request) => inferFrame(blob, request),
  getHealth: () => getHealth(),
  createObjectUrl: (blob) => URL.createObjectURL(blob),
  revokeObjectUrl: (url) => URL.revokeObjectURL(url),
  nowMs: () => Date.now(),
  intervalMs: config.frameIntervalMs,
  maxSidePx: config.frameMaxSidePx,
  healthIntervalMs: HEALTH_POLL_INTERVAL_MS,
};

/** What the server's own health report says about the model. */
type HealthReport = { status: AIStatus; reason: string | null };
/** What happened to the most recent frame sent to the model. */
type InferenceOutcome = "ok" | "failed" | "loading" | "error" | "not_configured";

const OUTCOME_STATUS: Record<InferenceOutcome, AIStatus> = {
  ok: "ready",
  failed: "offline",
  loading: "loading",
  error: "error",
  not_configured: "not_configured",
};

function reportFromHealth(health: HealthResponse): HealthReport {
  const { status, reason } = health.vision;
  return { status: status === "error" ? "offline" : status, reason: reason ?? null };
}

/** The server's health wins unless it says ready; then the latest frame decides. */
function deriveStatus(report: HealthReport, outcome: InferenceOutcome | null): AIStatus {
  if (report.status !== "ready") return report.status;
  return outcome ? OUTCOME_STATUS[outcome] : "ready";
}

function outcomeFromResult(result: InferenceResult): InferenceOutcome {
  if (result.status === "error") return "error";
  if (result.status === "not_configured") return "not_configured";
  return "ok";
}

/** Owns the frame sampler, the model's status and the latest analysed frame. Never touches the video. */
export function useLiveVision(options: LiveVisionOptions): LiveVision {
  const { source, enabled, deps: depOverrides } = options;
  const deps = useMemo(() => ({ ...defaultDeps, ...depOverrides }), [depOverrides]);

  const [healthReport, setHealthReport] = useState<HealthReport>({ status: "loading", reason: null });
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [outcome, setOutcome] = useState<InferenceOutcome | null>(null);
  const [frame, setFrame] = useState<AnalysedFrame | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [events, setEvents] = useState<TimelineEvent[]>([]);

  // Read at each tick, so changing the domain affects the next frame only.
  const latest = useRef(options);
  latest.current = options;
  const shownUrl = useRef<string | null>(null);
  const samplerRef = useRef<FrameSampler | null>(null);

  const checkHealth = useCallback(async () => {
    try {
      const latestHealth = await deps.getHealth();
      const report = reportFromHealth(latestHealth);
      setHealth(latestHealth);
      setHealthReport(report);
      // A reachable server clears an old "could not reach it"; other outcomes stay until a frame succeeds.
      if (report.status === "ready") setOutcome((current) => (current === "failed" ? null : current));
    } catch {
      setHealth(null);
      setHealthReport({ status: "offline", reason: null });
    }
  }, [deps]);

  useEffect(() => {
    void checkHealth();
    const timer = setInterval(() => void checkHealth(), deps.healthIntervalMs);
    return () => clearInterval(timer);
  }, [checkHealth, deps.healthIntervalMs]);

  const showResult = useCallback(
    (sampled: SampledResult) => {
      const objectUrl = deps.createObjectUrl(sampled.blob);
      if (shownUrl.current) deps.revokeObjectUrl(shownUrl.current);
      shownUrl.current = objectUrl;
      const { result } = sampled;
      setFrame({
        blob: sampled.blob,
        objectUrl,
        width: sampled.width,
        height: sampled.height,
        result,
        analysedAt: deps.nowMs(),
      });
      setLatencyMs(result.inferenceMs);
      setOutcome(outcomeFromResult(result));
      const newEvents = result.detections.map((detection) => ({
        id: `${result.inferenceId}:${detection.detectionId}`,
        inferenceId: result.inferenceId,
        detectionId: detection.detectionId,
        label: detection.label,
        score: detection.score,
        frameTimestamp: result.frameTimestamp,
        hasLocation: latest.current.hasLocation,
        modelName: result.model.name,
        frameBlob: sampled.blob,
      }));
      if (newEvents.length) setEvents((current) => [...newEvents.reverse(), ...current].slice(0, MAX_TIMELINE_EVENTS));
    },
    [deps],
  );

  useEffect(() => {
    if (!enabled || !source) return;
    const sampler = createFrameSampler({
      getFrameElement: () => source.getFrameElement(),
      intervalMs: deps.intervalMs,
      maxSidePx: deps.maxSidePx,
      encodeFrame: deps.encodeFrame,
      infer: (blob, { frameTimestamp }) =>
        deps.inferFrame(blob, {
          frameTimestamp,
          domainPackId: latest.current.domainPackId,
          captureSessionId: latest.current.captureSessionId,
        }),
      onResult: showResult,
      onSkip: () => {},
      onError: (error) => setOutcome(error instanceof ApiError && error.code === MODEL_LOADING_CODE ? "loading" : "failed"),
    });
    sampler.start();
    samplerRef.current = sampler;
    return () => {
      sampler.stop();
      samplerRef.current = null;
    };
  }, [enabled, source, deps, showResult]);

  useEffect(
    () => () => {
      if (shownUrl.current) deps.revokeObjectUrl(shownUrl.current);
      shownUrl.current = null;
    },
    [deps],
  );

  const retry = useCallback(() => {
    setOutcome(null);
    void checkHealth();
  }, [checkHealth]);

  const analyseNow = useCallback(() => samplerRef.current?.sampleNow(), []);

  return {
    analyseNow,
    status: deriveStatus(healthReport, outcome),
    reason: healthReport.reason,
    health,
    frame,
    latencyMs,
    events,
    retry,
  };
}
