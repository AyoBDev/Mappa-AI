import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import { LOW_ACCURACY_THRESHOLD_METRES } from "@/features/stream/constants";
import { PUBLISHER_FAILED_MESSAGE, type PhonePublisher, type PublisherStatus } from "@/features/stream/phonePublisher";
import { shouldSend, type SentFix } from "@/features/stream/telemetryThrottle";
import type { CaptureDeps, GpsFix } from "./captureDeps";
import type { PairCredential } from "./sessionApi";

export type FlowPhase = "insecure" | "intro" | "joining" | "pair_failed" | "active" | "stopped" | "ended";
export type CameraState = "starting" | "on" | "paused" | "denied" | "error";
export type GpsState = "acquiring" | "located" | "low_accuracy" | "unavailable";

export interface GpsView {
  state: GpsState;
  fix: GpsFix | null;
  /** Why there is no fix, when there is none. */
  reason: string | null;
}

export interface CaptureFlow {
  phase: FlowPhase;
  pairError: string | null;
  camera: CameraState;
  cameraProblem: string | null;
  stream: MediaStream | null;
  resolution: string | null;
  streamStatus: PublisherStatus | null;
  streamProblem: string | null;
  gps: GpsView;
  join: () => void;
  retryJoin: () => void;
  retryCamera: () => void;
  togglePause: () => void;
  stop: () => void;
}

const JOIN_FAILED_MESSAGE = "Could not join. Check the Wi-Fi and try again.";
const CAMERA_FAILED_PREFIX = "The camera could not start";
export const CAMERA_DENIED_INSTRUCTIONS =
  "Camera access was blocked. On iPhone, open Settings › Safari › Camera and choose Allow. " +
  "On Android Chrome, tap the lock icon by the address, open Site settings and allow Camera. " +
  "Then tap Try again.";

const SECRET_REFUSED_STATUS = 403;

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

function isPermissionDenied(error: unknown): boolean {
  return error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError");
}

function describeResolution(stream: MediaStream): string | null {
  const settings = stream.getVideoTracks()[0]?.getSettings();
  return settings?.width && settings.height ? `${settings.width} × ${settings.height}` : null;
}

function gpsStateFor(fix: GpsFix): GpsState {
  return fix.accuracyM !== null && fix.accuracyM > LOW_ACCURACY_THRESHOLD_METRES ? "low_accuracy" : "located";
}

const NO_FIX: GpsView = { state: "acquiring", fix: null, reason: null };

/** Only a link token (not a typed code) can be remembered: the token names the stored entry. */
function linkTokenOf(credential: PairCredential): string | null {
  return "token" in credential ? credential.token : null;
}

/**
 * The phone page's behaviour: pair, open the camera, publish video, track GPS, send positions.
 * A page reload with a remembered session skips pairing (the one-use link is already spent).
 */
export function useCaptureFlow(credential: PairCredential, deps: CaptureDeps): CaptureFlow {
  const linkToken = linkTokenOf(credential);
  const [rememberedSession] = useState(() => (linkToken ? deps.resumeStore.load(linkToken) : null));
  const [phase, setPhase] = useState<FlowPhase>(() => {
    if (!deps.canUseCamera()) return "insecure";
    return rememberedSession ? "joining" : "intro";
  });
  const [pairError, setPairError] = useState<string | null>(null);
  const [camera, setCamera] = useState<CameraState>("starting");
  const [cameraProblem, setCameraProblem] = useState<string | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [resolution, setResolution] = useState<string | null>(null);
  const [streamStatus, setStreamStatus] = useState<PublisherStatus | null>(null);
  const [streamProblem, setStreamProblem] = useState<string | null>(null);
  const [gps, setGps] = useState<GpsView>(NO_FIX);

  const session = useRef<{ sessionId: string; phoneSecret: string } | null>(null);
  const publisher = useRef<PhonePublisher | null>(null);
  const cameraStream = useRef<MediaStream | null>(null);
  const stopGps = useRef<(() => void) | null>(null);
  const releaseScreen = useRef<(() => void) | null>(null);
  const lastSent = useRef<SentFix | null>(null);
  const stopped = useRef(false);
  // Bumped on every teardown, so a camera request that was already running when the page was torn
  // down (React mounts effects twice in development) does not publish for a page that is gone.
  const runId = useRef(0);
  const finishRef = useRef<(finalPhase: "stopped" | "ended") => void>(() => {});

  const sendPosition = useCallback(
    (fix: GpsFix) => {
      const paired = session.current;
      if (!paired) return;
      const nowMs = deps.nowMs();
      if (!shouldSend(lastSent.current, fix, nowMs)) return;
      lastSent.current = { latitude: fix.latitude, longitude: fix.longitude, sentAtMs: nowMs };
      deps
        .sendTelemetry(paired.sessionId, paired.phoneSecret, {
          capturedAt: new Date(nowMs).toISOString(),
          latitude: fix.latitude,
          longitude: fix.longitude,
          ...(fix.accuracyM !== null && { accuracyM: fix.accuracyM }),
          ...(fix.headingDeg !== null && { headingDeg: fix.headingDeg }),
        })
        .catch((error: unknown) => {
          // A refused secret means the laptop ended this session; anything else is worth a retry
          // on the next fix, and a missed point is not worth interrupting the person for.
          if (error instanceof ApiError && error.status === SECRET_REFUSED_STATUS) finishRef.current("ended");
        });
    },
    [deps],
  );

  const startGps = useCallback(() => {
    setGps(NO_FIX);
    stopGps.current = deps.watchPosition(
      (fix) => {
        setGps({ state: gpsStateFor(fix), fix, reason: null });
        sendPosition(fix);
      },
      (reason) => setGps({ state: "unavailable", fix: null, reason }),
    );
  }, [deps, sendPosition]);

  const startCamera = useCallback(async () => {
    const paired = session.current;
    if (!paired) return;
    const startedInRun = runId.current;
    setCamera("starting");
    setCameraProblem(null);
    let opened: MediaStream;
    try {
      opened = await deps.openCamera();
    } catch (error) {
      if (isPermissionDenied(error)) {
        setCamera("denied");
        setCameraProblem(CAMERA_DENIED_INSTRUCTIONS);
      } else {
        setCamera("error");
        const reason = error instanceof Error && error.message ? `: ${error.message}` : "";
        setCameraProblem(`${CAMERA_FAILED_PREFIX}${reason}. Close other apps that use the camera and try again.`);
      }
      return;
    }
    if (stopped.current || runId.current !== startedInRun) {
      opened.getTracks().forEach((track) => track.stop());
      return;
    }
    cameraStream.current = opened;
    setStream(opened);
    setResolution(describeResolution(opened));
    const created = deps.createPublisher({
      sessionId: paired.sessionId,
      phoneSecret: paired.phoneSecret,
      stream: opened,
      onStatusChange: (status) => {
        // "stopped" that the person did not ask for means the laptop ended the session.
        if (status === "stopped" && !stopped.current) finishRef.current("stopped");
        setStreamStatus(status);
        setStreamProblem(status === "failed" ? (created.failureMessage ?? PUBLISHER_FAILED_MESSAGE) : null);
      },
    });
    publisher.current = created;
    setStreamStatus("connecting");
    created.start();
    setCamera("on");
  }, [deps]);

  const beginCapture = useCallback(async () => {
    setPhase("active");
    releaseScreen.current = deps.keepScreenOn();
    startGps();
    await startCamera();
  }, [deps, startCamera, startGps]);

  const join = useCallback(async () => {
    setPhase("joining");
    setPairError(null);
    try {
      session.current = await deps.pair(credential, deps.deviceLabel());
    } catch (error) {
      setPairError(errorMessage(error, JOIN_FAILED_MESSAGE));
      setPhase("pair_failed");
      return;
    }
    if (linkToken) deps.resumeStore.save(linkToken, session.current);
    await beginCapture();
  }, [beginCapture, credential, deps, linkToken]);

  const resume = useCallback(
    (remembered: NonNullable<typeof rememberedSession>) => {
      session.current = remembered;
      return beginCapture();
    },
    [beginCapture],
  );

  const teardown = useCallback(() => {
    stopped.current = true;
    runId.current += 1;
    publisher.current?.stop();
    cameraStream.current?.getTracks().forEach((track) => track.stop());
    stopGps.current?.();
    releaseScreen.current?.();
  }, []);

  /** The session is over, so forget it: a reload must not rejoin it. */
  const finish = useCallback(
    (finalPhase: "stopped" | "ended") => {
      if (linkToken) deps.resumeStore.clear(linkToken);
      teardown();
      setStream(null);
      setStreamStatus("stopped");
      setPhase(finalPhase);
    },
    [deps, linkToken, teardown],
  );

  finishRef.current = finish;
  const stop = useCallback(() => finish("stopped"), [finish]);

  const togglePause = useCallback(() => {
    const track = cameraStream.current?.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setCamera(track.enabled ? "on" : "paused");
  }, []);

  // React may run this effect twice in development (mount, clean up, mount), so re-arm on mount.
  useEffect(() => {
    stopped.current = false;
    if (rememberedSession) void resume(rememberedSession);
    return teardown;
  }, [teardown, resume, rememberedSession]);

  return {
    phase,
    pairError,
    camera,
    cameraProblem,
    stream,
    resolution,
    streamStatus,
    streamProblem,
    gps,
    join: () => void join(),
    retryJoin: () => setPhase("intro"),
    retryCamera: () => void startCamera(),
    togglePause,
    stop,
  };
}
