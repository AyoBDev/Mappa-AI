import { describe, expect, it } from "vitest";
import type { HealthResponse } from "@/lib/schemas";
import { describeHealth } from "./healthChip";

const READY: HealthResponse = {
  db: "ok",
  vision: { status: "ready", model: "grounding-dino-tiny", device: "mps" },
  publicAppUrl: "https://192.168.0.6:5173",
  lanIp: "192.168.0.6",
  certCoversLanIp: true,
  mapMode: "offline",
};

describe("describeHealth", () => {
  it("names the model and device from the server, and the LAN address with TLS OK", () => {
    expect(describeHealth(READY, "ready", null)).toEqual({
      visionText: "Vision: grounding-dino-tiny (mps)",
      networkText: "LAN 192.168.0.6 · TLS OK",
      visionOk: true,
      tooltip: null,
    });
  });

  it("warns when the certificate does not cover the LAN address, and never says TLS OK", () => {
    const text = describeHealth({ ...READY, certCoversLanIp: false }, "ready", null).networkText;
    expect(text).toBe("LAN 192.168.0.6 · TLS: cert does not cover LAN IP");
    expect(text).not.toContain("TLS OK");
  });

  it("shows a dash when the server has no LAN address", () => {
    expect(describeHealth({ ...READY, lanIp: null }, "ready", null).networkText).toBe("LAN — · TLS: cert does not cover LAN IP");
  });

  it.each([
    ["offline", "AI VISION OFFLINE"],
    ["error", "INFERENCE ERROR"],
    ["not_configured", "AI VISION NOT CONFIGURED"],
    ["loading", "AI VISION LOADING"],
  ] as const)("says the real status when the AI is %s", (status, words) => {
    const chip = describeHealth(READY, status, "the model file is missing");
    expect(chip.visionText).toBe(words);
    expect(chip.visionOk).toBe(false);
    expect(chip.tooltip).toBe("the model file is missing");
  });

  it("with no health report at all, says the AI is offline and never invents a model", () => {
    const chip = describeHealth(null, "offline", null);
    expect(chip.visionText).toBe("AI VISION OFFLINE");
    expect(chip.networkText).toBe("LAN —");
    expect(chip.visionOk).toBe(false);
  });
});
