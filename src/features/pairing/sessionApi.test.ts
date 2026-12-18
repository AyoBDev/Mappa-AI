import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import {
  createCaptureSession,
  createPrerecordedSession,
  endCaptureSession,
  getCaptureSession,
  pairPhone,
  sendTelemetry,
} from "./sessionApi";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function errorResponse(status: number, code: string, message: string) {
  return jsonResponse({ error: { code, message, requestId: "r-1" } }, status);
}

const CREATED = {
  sessionId: "s-1",
  pairingUrl: "https://192.168.0.10:5173/capture/tok",
  pairingCode: "123456",
  expiresAt: "2026-12-18T10:10:00+00:00",
};
const STATUS = {
  sessionId: "s-1",
  status: "paired",
  transport: "webrtc_local",
  deviceLabel: "Galaxy test",
  createdAt: "2026-12-18T10:00:00+00:00",
  startedAt: "2026-12-18T10:00:30+00:00",
  endedAt: null,
  lastTelemetry: {
    capturedAt: null,
    receivedAt: "2026-12-18T10:01:00+00:00",
    latitude: 8.4966,
    longitude: 4.5421,
    accuracyM: 12,
    headingDeg: null,
  },
};

describe("createCaptureSession", () => {
  it("posts and returns the pairing details", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(CREATED));

    const created = await createCaptureSession(fetchFn);

    expect(fetchFn).toHaveBeenCalledWith("/api/capture-sessions", { method: "POST" });
    expect(created).toEqual(CREATED);
  });
});

describe("getCaptureSession", () => {
  it("reads status and the last telemetry point", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(STATUS));

    const status = await getCaptureSession("s-1", fetchFn);

    expect(fetchFn.mock.calls[0][0]).toBe("/api/capture-sessions/s-1");
    expect(status.status).toBe("paired");
    expect(status.lastTelemetry?.accuracyM).toBe(12);
  });

  it("rejects a response that does not match the schema", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ ...STATUS, status: "flying" }));

    await expect(getCaptureSession("s-1", fetchFn)).rejects.toThrow(/Unexpected response/);
  });
});

describe("endCaptureSession", () => {
  it("posts to the end route", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ ...STATUS, status: "ended" }));

    const status = await endCaptureSession("s-1", fetchFn);

    expect(fetchFn).toHaveBeenCalledWith("/api/capture-sessions/s-1/end", { method: "POST" });
    expect(status.status).toBe("ended");
  });
});

describe("pairPhone", () => {
  it("pairs with a link token", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ sessionId: "s-1", phoneSecret: "secret" }));

    const result = await pairPhone({ token: "tok" }, "Galaxy test", fetchFn);

    const [path, init] = fetchFn.mock.calls[0];
    expect(path).toBe("/api/capture-sessions/pair");
    expect(JSON.parse(init.body)).toEqual({ token: "tok", deviceLabel: "Galaxy test" });
    expect(result).toEqual({ sessionId: "s-1", phoneSecret: "secret" });
  });

  it("pairs with a six-digit code", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ sessionId: "s-1", phoneSecret: "secret" }));

    await pairPhone({ code: "123456" }, "Galaxy test", fetchFn);

    expect(JSON.parse(fetchFn.mock.calls[0][1].body)).toEqual({ code: "123456", deviceLabel: "Galaxy test" });
  });

  it("surfaces the server's expired-link message", async () => {
    const message = "This link has expired. Ask for a new code.";
    const fetchFn = vi.fn().mockResolvedValue(errorResponse(410, "pairing_expired", message));

    const failure = await pairPhone({ token: "tok" }, "x", fetchFn).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).status).toBe(410);
    expect((failure as ApiError).message).toBe(message);
  });
});

describe("sendTelemetry", () => {
  const point = { capturedAt: "2026-12-18T10:00:58Z", latitude: 8.4966, longitude: 4.5421, accuracyM: 9 };

  it("sends the point with the phone secret header", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));

    await sendTelemetry("s-1", "secret", point, fetchFn);

    const [path, init] = fetchFn.mock.calls[0];
    expect(path).toBe("/api/capture-sessions/s-1/telemetry");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ "X-Phone-Secret": "secret", "Content-Type": "application/json" });
    expect(JSON.parse(init.body)).toEqual(point);
  });

  it("throws an ApiError when the server refuses", async () => {
    const fetchFn = vi.fn().mockResolvedValue(errorResponse(403, "forbidden", "Not allowed."));

    await expect(sendTelemetry("s-1", "bad", point, fetchFn)).rejects.toBeInstanceOf(ApiError);
  });

  it("throws a network ApiError when the laptop cannot be reached", async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(sendTelemetry("s-1", "secret", point, fetchFn)).rejects.toMatchObject({ code: "network_error" });
  });
});

describe("createPrerecordedSession", () => {
  it("posts to the prerecorded route and returns the running session", async () => {
    const clipStatus = { ...STATUS, transport: "prerecorded", deviceLabel: "Prerecorded clip", lastTelemetry: null };
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(clipStatus));

    const session = await createPrerecordedSession(fetchFn);

    expect(fetchFn).toHaveBeenCalledWith("/api/capture-sessions/prerecorded", { method: "POST" });
    expect(session.transport).toBe("prerecorded");
    expect(session.status).toBe("paired");
  });
});
