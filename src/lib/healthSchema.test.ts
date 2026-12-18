import { describe, expect, it } from "vitest";
import { healthSchema } from "./schemas";

const baseHealth = {
  db: "ok",
  publicAppUrl: "https://192.168.0.6:5173",
  lanIp: "192.168.0.6",
  certCoversLanIp: true,
  mapMode: "offline",
};

describe("healthSchema vision status", () => {
  it("keeps the reason the model failed to load", () => {
    const health = healthSchema.parse({
      ...baseHealth,
      vision: { status: "error", model: "grounding-dino-tiny", device: "mps", reason: "OSError: no weights" },
    });

    expect(health.vision.reason).toBe("OSError: no weights");
  });

  it("accepts a ready model with no reason", () => {
    const health = healthSchema.parse({
      ...baseHealth,
      vision: { status: "ready", model: "grounding-dino-tiny", device: "mps" },
    });

    expect(health.vision.reason).toBeUndefined();
  });
});
