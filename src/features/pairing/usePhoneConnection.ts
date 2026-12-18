import { useCallback, useEffect, useRef, useState } from "react";
import type { StatusState } from "@/components/ui";
import { SESSION_POLL_INTERVAL_MS } from "@/features/stream/constants";
import { streamPillState } from "@/features/stream/streamPill";
import { useFrameFreshness } from "@/features/stream/useFrameFreshness";
import type { StreamStatus, VideoSource } from "@/features/stream/videoSource";
import { ApiError } from "@/lib/api";
import type { CaptureSessionCreated, CaptureSessionStatus } from "@/lib/schemas";

export interface PhoneConnectionDeps {
  createSession(): Promise<CaptureSessionCreated>;
  getSession(sessionId: string): Promise<CaptureSessionStatus>;
  endSession(sessionId: string): Promise<CaptureSessionStatus>;
  createViewerSource(sessionId: string): VideoSource;
  nowMs(): number;
}

export type ConnectionPhase = "idle" | "creating" | "waiting" | "connected" | "expired" | "ended" | "locked" | "error";

export interface PhoneConnection {
  phase: ConnectionPhase;
  created: CaptureSessionCreated | null;
  status: CaptureSessionStatus | null;
  source: VideoSource | null;
  streamStatus: StreamStatus;
  framesAreFresh: boolean;
  /** The stream pill wording: LIVE only while frames are really arriving. */
  pill: StatusState;
  nowMs: number;
  error: string | null;
  connect: () => void;
  stop: () => void;
}

const CLOCK_TICK_MS = 1_000;
const CREATE_FAILED_MESSAGE = "Could not start a session.";

/** The laptop's side of connecting a phone: create a session, wait for pairing, then run the viewer. */
export function usePhoneConnection(deps: PhoneConnectionDeps): PhoneConnection {
  const [phase, setPhase] = useState<ConnectionPhase>("idle");
  const [created, setCreated] = useState<CaptureSessionCreated | null>(null);
  const [status, setStatus] = useState<CaptureSessionStatus | null>(null);
  const [source, setSource] = useState<VideoSource | null>(null);
  const [streamStatus, setStreamStatus] = useState<StreamStatus>("idle");
  const [nowMs, setNowMs] = useState(() => deps.nowMs());
  const [error, setError] = useState<string | null>(null);
  const [hasBeenLive, setHasBeenLive] = useState(false);

  const sourceRef = useRef<VideoSource | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);

  const releaseSource = useCallback(() => {
    unsubscribeRef.current?.();
    unsubscribeRef.current = null;
    sourceRef.current?.stop();
    sourceRef.current = null;
    setSource(null);
    setStreamStatus("idle");
    setHasBeenLive(false);
  }, []);

  const startViewer = useCallback(
    (sessionId: string) => {
      const viewer = deps.createViewerSource(sessionId);
      sourceRef.current = viewer;
      setSource(viewer);
      setStreamStatus(viewer.status);
      unsubscribeRef.current = viewer.onStatusChange(setStreamStatus);
      void viewer.start();
    },
    [deps],
  );

  const applyServerStatus = useCallback(
    (next: CaptureSessionStatus) => {
      setStatus(next);
      if (next.status === "paired" && sourceRef.current === null) {
        startViewer(next.sessionId);
        setPhase("connected");
      } else if (next.status === "ended") {
        releaseSource();
        setPhase("ended");
      } else if (next.status === "failed") {
        setPhase("locked");
      }
    },
    [releaseSource, startViewer],
  );

  const connect = useCallback(async () => {
    releaseSource();
    setError(null);
    setStatus(null);
    setPhase("creating");
    try {
      const next = await deps.createSession();
      setCreated(next);
      setNowMs(deps.nowMs());
      setPhase("waiting");
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : CREATE_FAILED_MESSAGE);
      setPhase("error");
    }
  }, [deps, releaseSource]);

  const stop = useCallback(async () => {
    const sessionId = created?.sessionId;
    const ending = sessionId ? deps.endSession(sessionId).catch(() => undefined) : Promise.resolve();
    releaseSource();
    setCreated(null);
    setStatus(null);
    setPhase("idle");
    await ending;
  }, [created, deps, releaseSource]);

  const isWatching = phase === "waiting" || phase === "connected";

  useEffect(() => {
    if (!isWatching) return;
    const clock = setInterval(() => setNowMs(deps.nowMs()), CLOCK_TICK_MS);
    return () => clearInterval(clock);
  }, [isWatching, deps]);

  useEffect(() => {
    if (phase === "waiting" && created && nowMs >= Date.parse(created.expiresAt)) setPhase("expired");
  }, [phase, created, nowMs]);

  useEffect(() => {
    if (!isWatching || !created) return;
    let cancelled = false;
    const poll = setInterval(() => {
      deps
        .getSession(created.sessionId)
        .then((next) => {
          if (!cancelled) applyServerStatus(next);
        })
        .catch(() => {
          // Keep the last known status and try again on the next tick.
        });
    }, SESSION_POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(poll);
    };
  }, [isWatching, created, deps, applyServerStatus]);

  useEffect(() => releaseSource, [releaseSource]);

  const frameElement = source?.getFrameElement();
  const framesAreFresh = useFrameFreshness(frameElement instanceof HTMLVideoElement ? frameElement : null);

  useEffect(() => {
    if (framesAreFresh) setHasBeenLive(true);
  }, [framesAreFresh]);

  return {
    phase,
    created,
    status,
    source,
    streamStatus,
    framesAreFresh,
    pill: source ? streamPillState(streamStatus, framesAreFresh, hasBeenLive) : "stream_offline",
    nowMs,
    error,
    connect: () => void connect(),
    stop: () => void stop(),
  };
}
