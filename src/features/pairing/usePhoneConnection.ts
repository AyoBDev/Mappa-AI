import { useCallback, useEffect, useRef, useState } from "react";
import type { StatusState } from "@/components/ui";
import { SESSION_POLL_INTERVAL_MS } from "@/features/stream/constants";
import { streamPillState } from "@/features/stream/streamPill";
import { useFrameStats } from "@/features/stream/useFrameFreshness";
import type { StreamStatus, VideoSource } from "@/features/stream/videoSource";
import { ApiError } from "@/lib/api";
import type { CaptureSessionCreated, CaptureSessionStatus } from "@/lib/schemas";

/** Remembers the paired session id for the life of the browser tab, so a page reload can rejoin it. */
export interface SessionMemory {
  load(): string | null;
  save(sessionId: string): void;
  clear(): void;
}

export interface PhoneConnectionDeps {
  createSession(): Promise<CaptureSessionCreated>;
  getSession(sessionId: string): Promise<CaptureSessionStatus>;
  endSession(sessionId: string): Promise<CaptureSessionStatus>;
  createViewerSource(sessionId: string): VideoSource;
  nowMs(): number;
  /** Optional: without it a reload loses the session and the operator scans again. */
  sessionMemory?: SessionMemory;
  /** The prerecorded clip fallback. All three are needed for the clip option to be offered. */
  isClipAvailable?(): Promise<boolean>;
  createClipSession?(): Promise<CaptureSessionStatus>;
  createClipSource?(): VideoSource;
}

export type ConnectionPhase = "idle" | "creating" | "waiting" | "connected" | "expired" | "ended" | "locked" | "error";

export interface PhoneConnection {
  phase: ConnectionPhase;
  created: CaptureSessionCreated | null;
  status: CaptureSessionStatus | null;
  source: VideoSource | null;
  /** The session being watched or run (a phone session, or the prerecorded clip's). */
  sessionId: string | null;
  streamStatus: StreamStatus;
  framesAreFresh: boolean;
  /** Frames per second measured from real frame arrivals; null while it cannot be measured. */
  framesPerSecond: number | null;
  /** Whether the prerecorded clip can be used: null while checking, false when missing or unsupported. */
  clipAvailable: boolean | null;
  /** The stream pill wording: LIVE only while frames are really arriving. */
  pill: StatusState;
  nowMs: number;
  error: string | null;
  /** Why the last End session did not end the session; the session is kept so it can be tried again. */
  endError: string | null;
  connect: () => void;
  /** Use the prerecorded demo clip instead of a phone. */
  startClip: () => void;
  stop: () => void;
}

const CLOCK_TICK_MS = 1_000;
const CREATE_FAILED_MESSAGE = "Could not start a session.";
const CLIP_FAILED_MESSAGE = "Could not start the prerecorded clip.";
const END_FAILED_MESSAGE = "Could not end the session: the server did not answer. Try again.";
const NOT_FOUND_HTTP_STATUS = 404;

/** The server answered and does not know this session (as opposed to not answering at all). */
function isUnknownSession(failure: unknown): boolean {
  return failure instanceof ApiError && failure.status === NOT_FOUND_HTTP_STATUS;
}

/** The laptop's side of connecting a phone: create a session, wait for pairing, then run the viewer. */
export function usePhoneConnection(deps: PhoneConnectionDeps): PhoneConnection {
  const [phase, setPhase] = useState<ConnectionPhase>("idle");
  const [created, setCreated] = useState<CaptureSessionCreated | null>(null);
  const [status, setStatus] = useState<CaptureSessionStatus | null>(null);
  const [source, setSource] = useState<VideoSource | null>(null);
  const [streamStatus, setStreamStatus] = useState<StreamStatus>("idle");
  const [nowMs, setNowMs] = useState(() => deps.nowMs());
  const [error, setError] = useState<string | null>(null);
  const [endError, setEndError] = useState<string | null>(null);
  const [hasBeenLive, setHasBeenLive] = useState(false);
  /** The session being watched: a new one from `connect`, or one rejoined after a reload. */
  const [sessionId, setSessionId] = useState<string | null>(null);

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
        setSessionId(next.sessionId);
        setPhase("connected");
        deps.sessionMemory?.save(next.sessionId);
      } else if (next.status === "ended") {
        releaseSource();
        deps.sessionMemory?.clear();
        setPhase("ended");
      } else if (next.status === "failed") {
        setPhase("locked");
      }
    },
    [deps, releaseSource, startViewer],
  );

  const connect = useCallback(async () => {
    releaseSource();
    setError(null);
    setStatus(null);
    setPhase("creating");
    try {
      const next = await deps.createSession();
      setCreated(next);
      setSessionId(next.sessionId);
      setNowMs(deps.nowMs());
      setPhase("waiting");
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : CREATE_FAILED_MESSAGE);
      setPhase("error");
    }
  }, [deps, releaseSource]);

  const startClip = useCallback(async () => {
    if (!deps.createClipSession || !deps.createClipSource) return;
    // A phone session still waiting to be paired is abandoned, not left open.
    if (sessionId) void deps.endSession(sessionId).catch(() => undefined);
    releaseSource();
    setError(null);
    setStatus(null);
    setCreated(null);
    setPhase("creating");
    try {
      const clipSession = await deps.createClipSession();
      const clip = deps.createClipSource();
      sourceRef.current = clip;
      setSource(clip);
      setStreamStatus(clip.status);
      unsubscribeRef.current = clip.onStatusChange(setStreamStatus);
      void clip.start();
      setStatus(clipSession);
      setSessionId(clipSession.sessionId);
      setNowMs(deps.nowMs());
      // Not saved in session memory: after a reload the laptop must not try to rejoin a clip as a phone.
      setPhase("connected");
    } catch {
      setError(CLIP_FAILED_MESSAGE);
      setPhase("error");
    }
  }, [deps, sessionId, releaseSource]);

  const stop = useCallback(async () => {
    // Wait for the server: if it never heard the end, the phone keeps its camera on, so the laptop
    // must not look ended either. A session the server no longer knows is already over.
    if (sessionId) {
      try {
        await deps.endSession(sessionId);
      } catch (failure) {
        if (!isUnknownSession(failure)) {
          setEndError(END_FAILED_MESSAGE);
          return;
        }
      }
    }
    setEndError(null);
    releaseSource();
    deps.sessionMemory?.clear();
    setCreated(null);
    setSessionId(null);
    setStatus(null);
    setPhase("idle");
  }, [sessionId, deps, releaseSource]);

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
    if (!isWatching || !sessionId) return;
    let cancelled = false;
    const poll = setInterval(() => {
      deps
        .getSession(sessionId)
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
  }, [isWatching, sessionId, deps, applyServerStatus]);

  useEffect(() => releaseSource, [releaseSource]);

  // After a page reload, rejoin the session this tab was last connected to.
  useEffect(() => {
    const remembered = deps.sessionMemory?.load();
    if (!remembered) return;
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const tryToRejoin = () => {
      deps
        .getSession(remembered)
        .then((next) => {
          if (cancelled) return;
          if (next.status === "paired") applyServerStatus(next);
          else deps.sessionMemory?.clear();
        })
        .catch((failure) => {
          if (cancelled) return;
          if (isUnknownSession(failure)) deps.sessionMemory?.clear();
          else retry = setTimeout(tryToRejoin, SESSION_POLL_INTERVAL_MS); // the server may be restarting
        });
    };
    tryToRejoin();
    return () => {
      cancelled = true;
      clearTimeout(retry);
    };
    // Only on mount: later changes are driven by connect, stop and the poll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [clipAvailable, setClipAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    if (!deps.isClipAvailable || !deps.createClipSession || !deps.createClipSource) {
      setClipAvailable(false);
      return;
    }
    let cancelled = false;
    deps.isClipAvailable().then(
      (available) => !cancelled && setClipAvailable(available),
      () => !cancelled && setClipAvailable(false),
    );
    return () => {
      cancelled = true;
    };
  }, [deps]);

  const frameElement = source?.getFrameElement();
  const { fresh: framesAreFresh, framesPerSecond } = useFrameStats(frameElement instanceof HTMLVideoElement ? frameElement : null);

  useEffect(() => {
    if (framesAreFresh) setHasBeenLive(true);
  }, [framesAreFresh]);

  return {
    phase,
    created,
    status,
    source,
    sessionId,
    streamStatus,
    framesAreFresh,
    framesPerSecond,
    clipAvailable,
    pill: source ? streamPillState(streamStatus, framesAreFresh, hasBeenLive, source.kind) : "stream_offline",
    nowMs,
    error,
    endError,
    connect: () => void connect(),
    startClip: () => void startClip(),
    stop: () => void stop(),
  };
}
