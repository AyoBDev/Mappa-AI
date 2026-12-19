import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, readConfig } from "./config";

describe("readConfig", () => {
  it("uses the documented defaults when nothing is set", () => {
    expect(readConfig({})).toEqual(DEFAULT_CONFIG);
    expect(DEFAULT_CONFIG).toMatchObject({
      appMode: "live",
      frameIntervalMs: 1000,
      frameMaxSidePx: 640,
      mapMode: "offline",
      mapPmtilesUrl: "/maps/ilorin.pmtiles",
      mapOnlineStyleUrl: "https://tiles.openfreemap.org/styles/liberty",
      stunUrls: [],
      recordingUrl: "",
    });
  });

  it("reads valid values", () => {
    const config = readConfig({
      VITE_APP_MODE: "showcase",
      VITE_FRAME_INTERVAL_MS: "500",
      VITE_FRAME_MAX_SIDE_PX: "320",
      VITE_MAP_MODE: "online",
      VITE_MAP_PMTILES_URL: "/maps/other.pmtiles",
      VITE_MAP_ONLINE_STYLE_URL: "https://example.test/style.json",
      VITE_STUN_URLS: "stun:a.test:3478, stun:b.test:3478",
      VITE_RECORDING_URL: "https://example.test/rec",
    });
    expect(config).toEqual({
      appMode: "showcase",
      frameIntervalMs: 500,
      frameMaxSidePx: 320,
      mapMode: "online",
      mapPmtilesUrl: "/maps/other.pmtiles",
      mapOnlineStyleUrl: "https://example.test/style.json",
      stunUrls: ["stun:a.test:3478", "stun:b.test:3478"],
      recordingUrl: "https://example.test/rec",
    });
  });

  it("falls back to defaults for invalid or missing enum values", () => {
    const config = readConfig({ VITE_APP_MODE: "demo", VITE_MAP_MODE: "satellite" });
    expect(config.appMode).toBe("live");
    expect(config.mapMode).toBe("offline");
  });

  it.each(["abc", "0", "-5", "", "1.5e", "Infinity"])("falls back for the invalid number %j", (value) => {
    const config = readConfig({ VITE_FRAME_INTERVAL_MS: value, VITE_FRAME_MAX_SIDE_PX: value });
    expect(config.frameIntervalMs).toBe(1000);
    expect(config.frameMaxSidePx).toBe(640);
  });

  it("treats blank strings as missing and ignores non-string values", () => {
    const config = readConfig({ VITE_MAP_PMTILES_URL: "   ", VITE_STUN_URLS: " , ", VITE_RECORDING_URL: 42 });
    expect(config.mapPmtilesUrl).toBe("/maps/ilorin.pmtiles");
    expect(config.stunUrls).toEqual([]);
    expect(config.recordingUrl).toBe("");
  });
});
