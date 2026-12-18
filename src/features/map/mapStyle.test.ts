import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "@/config";
import { buildOfflineStyle, resolveStyle } from "./mapStyle";

const ORIGIN = "https://localhost:5173";
const FONTS_ON_DISK = readdirSync("public/maps/fonts");
/** Only requested for Devanagari script text, which Ilorin never shows (DECISIONS.md, Block 0). */
const SCRIPT_ONLY_FONT = "Noto Sans Devanagari Regular v1";

function fontsRequestedBy(value: unknown, found = new Set<string>()): Set<string> {
  if (typeof value === "string" && value.startsWith("Noto Sans")) found.add(value);
  else if (Array.isArray(value)) value.forEach((item) => fontsRequestedBy(item, found));
  else if (value && typeof value === "object") Object.values(value).forEach((item) => fontsRequestedBy(item, found));
  return found;
}

describe("buildOfflineStyle", () => {
  const style = buildOfflineStyle(ORIGIN, "/maps/ilorin.pmtiles");

  it("serves glyphs and sprites from the local /maps folder", () => {
    expect(style.glyphs).toBe(`${ORIGIN}/maps/fonts/{fontstack}/{range}.pbf`);
    expect(style.sprite).toBe(`${ORIGIN}/maps/sprites/v4/light`);
  });

  it("reads vector tiles from the local pmtiles file through the pmtiles protocol", () => {
    expect(style.sources.protomaps).toMatchObject({ type: "vector", url: `pmtiles://${ORIGIN}/maps/ilorin.pmtiles` });
  });

  it("keeps OpenStreetMap attribution on the tile source", () => {
    expect(JSON.stringify(style.sources.protomaps)).toContain("OpenStreetMap");
  });

  it("has layers and requests only fonts that exist on disk", () => {
    expect(style.layers.length).toBeGreaterThan(20);
    const fonts = [...fontsRequestedBy(style.layers)].filter((font) => font !== SCRIPT_ONLY_FONT);
    expect(fonts.length).toBeGreaterThan(0);
    for (const font of fonts) expect(FONTS_ON_DISK).toContain(font);
    expect(FONTS_ON_DISK.sort()).toEqual(["Noto Sans Italic", "Noto Sans Medium", "Noto Sans Regular"]);
  });

  it("never points at a remote tile or font host", () => {
    const text = JSON.stringify(style);
    expect(text).not.toContain("tile.openstreetmap.org");
    expect(text).not.toMatch(/https?:\/\/(?!localhost)/);
  });

  it("uses brand tones only for the background", () => {
    const background = style.layers.find((layer) => layer.type === "background");
    expect(background?.paint).toMatchObject({ "background-color": "#eef2f5" });
  });
});

describe("resolveStyle", () => {
  it("offline mode returns the local style object", () => {
    const style = resolveStyle({ ...DEFAULT_CONFIG, mapMode: "offline" }, ORIGIN);
    expect(typeof style).toBe("object");
  });

  it("online mode returns the configured style URL", () => {
    const style = resolveStyle({ ...DEFAULT_CONFIG, mapMode: "online", mapOnlineStyleUrl: "https://example.test/s.json" }, ORIGIN);
    expect(style).toBe("https://example.test/s.json");
  });

  it("makes a relative pmtiles url absolute and leaves an absolute one alone", () => {
    const relative = resolveStyle({ ...DEFAULT_CONFIG, mapPmtilesUrl: "/maps/x.pmtiles" }, ORIGIN);
    expect(JSON.stringify(relative)).toContain(`pmtiles://${ORIGIN}/maps/x.pmtiles`);
    const absolute = resolveStyle({ ...DEFAULT_CONFIG, mapPmtilesUrl: "https://cdn.test/y.pmtiles" }, ORIGIN);
    expect(JSON.stringify(absolute)).toContain("pmtiles://https://cdn.test/y.pmtiles");
  });
});
