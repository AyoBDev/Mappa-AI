import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import type { HealthResponse } from "@/lib/schemas";
import { useLiveVision, type LiveVisionDeps } from "./useLiveVision";

const HEALTH_INTERVAL_MS = 5_000;
const READY: HealthResponse = {
  db: "ok",
  vision: { status: "ready", model: "grounding-dino-tiny", device: "mps" },
  publicAppUrl: "",
  lanIp: "192.168.0.6",
  certCoversLanIp: true,
  mapMode: "offline",
};

function setup(getHealth: LiveVisionDeps["getHealth"]) {
  const deps: Partial<LiveVisionDeps> = { getHealth, healthIntervalMs: HEALTH_INTERVAL_MS };
  return renderHook(() => useLiveVision({ source: null, enabled: false, domainPackId: "government", captureSessionId: null, hasLocation: false, deps }));
}

const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("useLiveVision health", () => {
  it("has no health until the server answers, then exposes the server's own report", async () => {
    const { result } = setup(vi.fn(async () => READY));
    expect(result.current.health).toBeNull();
    await pass(0);
    expect(result.current.health).toEqual(READY);
  });

  it("drops the health report when the server stops answering, so nothing stale is shown", async () => {
    let reachable = true;
    const getHealth = vi.fn(async () => {
      if (!reachable) throw new ApiError("network_error", "down", 0);
      return READY;
    });
    const { result } = setup(getHealth);
    await pass(0);
    reachable = false;
    await pass(HEALTH_INTERVAL_MS);
    expect(result.current.health).toBeNull();
    expect(result.current.status).toBe("offline");
  });
});
