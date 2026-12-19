import { act, renderHook } from "@testing-library/react";
import { StrictMode, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import type { CaptureSessionStatus } from "@/lib/schemas";
import { FakeVideoSource } from "@/test/fakeVideoSource";
import { usePhoneConnection, type PhoneConnectionDeps, type SessionMemory } from "./usePhoneConnection";

const SESSION_ID = "s-1";
const POLL_MS = 2_000;
const NOW = Date.parse("2026-12-18T10:00:00Z");

function sessionStatus(status: CaptureSessionStatus["status"]): CaptureSessionStatus {
  return {
    sessionId: SESSION_ID,
    status,
    transport: "webrtc_local",
    deviceLabel: "Galaxy test",
    createdAt: new Date(NOW).toISOString(),
    startedAt: null,
    endedAt: null,
    lastTelemetry: null,
  };
}

function memoryHolding(initial: string | null): SessionMemory & { current: string | null } {
  const memory = {
    current: initial,
    load: () => memory.current,
    save: (id: string) => {
      memory.current = id;
    },
    clear: () => {
      memory.current = null;
    },
  };
  return memory;
}

function setup(options: { remembered?: string | null; getSession?: PhoneConnectionDeps["getSession"] } = {}) {
  const memory = memoryHolding(options.remembered ?? null);
  const source = new FakeVideoSource();
  const deps: PhoneConnectionDeps = {
    createSession: vi.fn(async () => ({
      sessionId: SESSION_ID,
      pairingUrl: "https://192.168.0.10:5173/capture/tok",
      pairingCode: "123456",
      expiresAt: new Date(NOW + 600_000).toISOString(),
    })),
    getSession: options.getSession ?? vi.fn(async () => sessionStatus("paired")),
    endSession: vi.fn(async () => sessionStatus("ended")),
    createViewerSource: vi.fn(() => source),
    nowMs: () => Date.now(),
    sessionMemory: memory,
  };
  const wrapper = ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>;
  const hook = renderHook(() => usePhoneConnection(deps), { wrapper });
  const pass = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  return { ...hook, deps, memory, source, pass };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe("remembering the paired session", () => {
  it("remembers the session id once the phone has paired", async () => {
    const { result, memory, pass } = setup();
    act(() => result.current.connect());
    await pass(0);

    await pass(POLL_MS);

    expect(result.current.phase).toBe("connected");
    expect(memory.current).toBe(SESSION_ID);
  });

  it("forgets it when the operator stops the session", async () => {
    const { result, memory, pass } = setup();
    act(() => result.current.connect());
    await pass(0);
    await pass(POLL_MS);

    act(() => result.current.stop());
    await pass(0);

    expect(memory.current).toBeNull();
  });

  it("forgets it when the server says the session has ended", async () => {
    const { result, memory, deps, pass } = setup();
    act(() => result.current.connect());
    await pass(0);
    await pass(POLL_MS);
    vi.mocked(deps.getSession).mockResolvedValue(sessionStatus("ended"));

    await pass(POLL_MS);

    expect(result.current.phase).toBe("ended");
    expect(memory.current).toBeNull();
  });
});

describe("rejoining after a page reload", () => {
  it("goes straight back to the connected session without creating a new one", async () => {
    const { result, deps, pass } = setup({ remembered: SESSION_ID });

    await pass(0);

    expect(result.current.phase).toBe("connected");
    expect(deps.createSession).not.toHaveBeenCalled();
    expect(deps.createViewerSource).toHaveBeenCalledWith(SESSION_ID);
  });

  it("knows the session id after rejoining, so capture still works after a reload", async () => {
    const { result, pass } = setup({ remembered: SESSION_ID });

    await pass(0);

    expect(result.current.sessionId).toBe(SESSION_ID);
    expect(result.current.created).toBeNull();
  });

  it("starts exactly one viewer, even when React mounts the page twice", async () => {
    const { deps, pass } = setup({ remembered: SESSION_ID });

    await pass(0);

    expect(deps.createViewerSource).toHaveBeenCalledTimes(1);
  });

  it("stays idle and forgets the session when the server says it has ended", async () => {
    const getSession = vi.fn(async () => sessionStatus("ended"));
    const { result, memory, deps, pass } = setup({ remembered: SESSION_ID, getSession });

    await pass(0);

    expect(result.current.phase).toBe("idle");
    expect(memory.current).toBeNull();
    expect(deps.createViewerSource).not.toHaveBeenCalled();
  });

  it("stays idle and forgets the session when the server no longer knows it", async () => {
    const getSession = vi.fn(async () => {
      throw new ApiError("not_found", "Session not found.", 404);
    });
    const { result, memory, pass } = setup({ remembered: SESSION_ID, getSession });

    await pass(0);

    expect(result.current.phase).toBe("idle");
    expect(memory.current).toBeNull();
  });

  it("keeps trying while the server is unreachable, then rejoins", async () => {
    const getSession = vi
      .fn<PhoneConnectionDeps["getSession"]>()
      .mockRejectedValueOnce(new ApiError("network_error", "Could not reach the Mappa server.", 0))
      .mockResolvedValue(sessionStatus("paired"));
    const { result, memory, pass } = setup({ remembered: SESSION_ID, getSession });
    await pass(0);
    expect(result.current.phase).toBe("idle");
    expect(memory.current).toBe(SESSION_ID);

    await pass(POLL_MS);

    expect(result.current.phase).toBe("connected");
  });

  it("does nothing when no session was remembered", async () => {
    const { result, deps, pass } = setup({ remembered: null });

    await pass(POLL_MS);

    expect(result.current.phase).toBe("idle");
    expect(deps.getSession).not.toHaveBeenCalled();
  });
});
