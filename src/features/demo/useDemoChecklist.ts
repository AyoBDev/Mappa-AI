import { useCallback, useEffect, useMemo, useState } from "react";
import { createBrowserSessionMemory } from "@/features/pairing/phoneConnectionDeps";
import { transportLabel } from "@/features/pairing/deviceState";
import { getCaptureSession } from "@/features/pairing/sessionApi";
import { isClipAvailable } from "@/features/stream/prerecordedSource";
import { inferFrame } from "@/features/vision/inferClient";
import type { HealthResponse } from "@/lib/schemas";
import { allRequiredChecksPass, buildChecklist, type CheckRow } from "./demoChecklist";
import { fetchDemoPhoto, isMapFilePresent, listDemoPhotos } from "./demoApi";
import { runWarmUp, type WarmUpDeps, type WarmUpState } from "./warmUp";

export const NO_SESSION_LABEL = "No session yet";

/** Everything the pre-flight page needs from outside; tests pass fakes. */
export interface DemoChecksDeps {
  isMapFilePresent(): Promise<boolean>;
  isClipAvailable(): Promise<boolean>;
  loadTransportLabel(): Promise<string>;
  warmUp: WarmUpDeps;
}

async function loadRememberedTransportLabel(): Promise<string> {
  const sessionId = createBrowserSessionMemory(window.sessionStorage).load();
  if (!sessionId) return NO_SESSION_LABEL;
  try {
    return transportLabel((await getCaptureSession(sessionId)).transport);
  } catch {
    return NO_SESSION_LABEL;
  }
}

export function createBrowserDemoChecksDeps(): DemoChecksDeps {
  return {
    isMapFilePresent: () => isMapFilePresent(),
    isClipAvailable: () => isClipAvailable(),
    loadTransportLabel: loadRememberedTransportLabel,
    warmUp: {
      listPhotos: () => listDemoPhotos(),
      fetchPhoto: (name) => fetchDemoPhoto(name),
      infer: (frame, request) => inferFrame(frame, request),
      now: () => new Date().toISOString(),
    },
  };
}

export interface DemoChecklist {
  rows: CheckRow[];
  allRequiredPass: boolean;
  failingCount: number;
  clipAvailable: boolean | null;
  warmUp: WarmUpState;
  runTestInference: () => void;
}

export function useDemoChecklist(
  health: HealthResponse | null,
  healthError: string | null,
  deps: DemoChecksDeps,
): DemoChecklist {
  const [mapFilePresent, setMapFilePresent] = useState<boolean | null>(null);
  const [clipAvailable, setClipAvailable] = useState<boolean | null>(null);
  const [transport, setTransport] = useState(NO_SESSION_LABEL);
  const [warmUp, setWarmUp] = useState<WarmUpState>({ state: "idle" });

  useEffect(() => {
    let cancelled = false;
    const whenKnown = <T,>(load: Promise<T>, apply: (value: T) => void) =>
      load.then((value) => !cancelled && apply(value)).catch(() => undefined);
    whenKnown(deps.isMapFilePresent(), setMapFilePresent);
    whenKnown(deps.isClipAvailable(), setClipAvailable);
    whenKnown(deps.loadTransportLabel(), setTransport);
    return () => {
      cancelled = true;
    };
  }, [deps]);

  const runTestInference = useCallback(() => {
    setWarmUp({ state: "running" });
    void runWarmUp(deps.warmUp).then(setWarmUp);
  }, [deps]);

  const rows = useMemo(
    () => buildChecklist({ health, healthError, warmUp, clipAvailable, mapFilePresent, transportLabel: transport }),
    [health, healthError, warmUp, clipAvailable, mapFilePresent, transport],
  );
  return {
    rows,
    allRequiredPass: allRequiredChecksPass(rows),
    failingCount: rows.filter((row) => !row.optional && row.state !== "pass").length,
    clipAvailable,
    warmUp,
    runTestInference,
  };
}
