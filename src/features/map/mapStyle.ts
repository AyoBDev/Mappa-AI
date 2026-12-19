import { LIGHT, layers, type Flavor } from "@protomaps/basemaps";
import type { StyleSpecification } from "maplibre-gl";
import type { AppConfig } from "@/config";

/** Brand tones only (CORE section 8): mist ground, a navy-tinted water, a faint lime-tinted green, white roads. */
const MIST = "#eef2f5";
const LINE = "#dde3e8";
const ROAD_CASING = "#cfd8df";
const SLATE = "#5a6e7c";
const NAVY = "#102c40";
const WHITE = "#ffffff";
const WATER = "#c9d9e4";
const GREEN = "#e4edd6";
const BUILDING = "#e1e7ec";
const LANDUSE = "#e7ecf0";

const GREEN_KEYS = new Set(["park_a", "park_b", "wood_a", "wood_b", "scrub_a", "scrub_b", "zoo", "beach", "sand"]);
const LANDUSE_KEYS = new Set(["industrial", "hospital", "school", "pedestrian", "aerodrome", "runway", "military", "glacier"]);
const SOURCE_ID = "protomaps";
const PMTILES_SCHEME = "pmtiles://";
const GLYPHS_PATH = "/maps/fonts/{fontstack}/{range}.pbf";
const SPRITE_PATH = "/maps/sprites/v4/light";
const ATTRIBUTION = "© OpenStreetMap contributors";
const FONT_KEYS = new Set(["regular", "bold", "italic"]);

/** One brand tone for each key of the Protomaps flavor, so the map has depth but stays on-brand. */
function toneFor(key: string): string {
  if (key.endsWith("_label_halo")) return WHITE;
  if (key === "city_label" || key === "state_label" || key === "country_label") return NAVY;
  if (key.endsWith("_label") || key === "boundaries" || key === "railway") return SLATE;
  if (key === "water") return WATER;
  if (key === "buildings") return BUILDING;
  if (key === "pier") return LINE;
  if (GREEN_KEYS.has(key)) return GREEN;
  if (LANDUSE_KEYS.has(key)) return LANDUSE;
  if (key.includes("casing")) return ROAD_CASING;
  if (/^(minor|major|highway|link|other|bridges_|tunnel_)/.test(key)) return WHITE;
  return MIST;
}

/** The Protomaps light flavor with every colour replaced by a brand tone. */
export function brandFlavor(): Flavor {
  const flavor: Record<string, unknown> = { ...LIGHT };
  for (const [key, value] of Object.entries(LIGHT)) {
    if (typeof value === "string" && !FONT_KEYS.has(key)) flavor[key] = toneFor(key);
    else if (value && typeof value === "object") {
      flavor[key] = Object.fromEntries(Object.keys(value).map((name) => [name, SLATE]));
    }
  }
  return flavor as unknown as Flavor;
}

function absolute(url: string, origin: string): string {
  return /^https?:\/\//.test(url) ? url : `${origin}${url}`;
}

/** Offline style: local PMTiles file, glyphs and sprites served from /maps (no internet). */
export function buildOfflineStyle(origin: string, pmtilesUrl: string): StyleSpecification {
  return {
    version: 8,
    glyphs: `${origin}${GLYPHS_PATH}`,
    sprite: `${origin}${SPRITE_PATH}`,
    sources: {
      [SOURCE_ID]: { type: "vector", url: `${PMTILES_SCHEME}${absolute(pmtilesUrl, origin)}`, attribution: ATTRIBUTION },
    },
    layers: layers(SOURCE_ID, brandFlavor(), { lang: "en" }) as StyleSpecification["layers"],
  };
}

export function resolveStyle(config: AppConfig, origin: string): StyleSpecification | string {
  return config.mapMode === "online" ? config.mapOnlineStyleUrl : buildOfflineStyle(origin, config.mapPmtilesUrl);
}
