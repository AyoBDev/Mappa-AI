/** Frontend configuration. The only place that reads `import.meta.env` (CORE section 1). */

export type AppMode = "live" | "showcase";
export type MapMode = "offline" | "online";

export interface AppConfig {
  appMode: AppMode;
  frameIntervalMs: number;
  frameMaxSidePx: number;
  mapMode: MapMode;
  mapPmtilesUrl: string;
  mapOnlineStyleUrl: string;
  stunUrls: string[];
  recordingUrl: string;
}

export const DEFAULT_CONFIG: AppConfig = {
  appMode: "live",
  frameIntervalMs: 1000,
  frameMaxSidePx: 640,
  mapMode: "offline",
  mapPmtilesUrl: "/maps/ilorin.pmtiles",
  mapOnlineStyleUrl: "https://tiles.openfreemap.org/styles/liberty",
  stunUrls: [],
  recordingUrl: "",
};

type RawEnv = Record<string, unknown>;

function text(env: RawEnv, key: string, fallback: string): string {
  const value = env[key];
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function oneOf<T extends string>(env: RawEnv, key: string, allowed: readonly T[], fallback: T): T {
  const value = env[key];
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function positiveNumber(env: RawEnv, key: string, fallback: number): number {
  const value = env[key];
  if (typeof value !== "string" || !value.trim()) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function list(env: RawEnv, key: string): string[] {
  const value = env[key];
  if (typeof value !== "string") return [];
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function readConfig(env: RawEnv): AppConfig {
  const defaults = DEFAULT_CONFIG;
  return {
    appMode: oneOf(env, "VITE_APP_MODE", ["live", "showcase"], defaults.appMode),
    frameIntervalMs: positiveNumber(env, "VITE_FRAME_INTERVAL_MS", defaults.frameIntervalMs),
    frameMaxSidePx: positiveNumber(env, "VITE_FRAME_MAX_SIDE_PX", defaults.frameMaxSidePx),
    mapMode: oneOf(env, "VITE_MAP_MODE", ["offline", "online"], defaults.mapMode),
    mapPmtilesUrl: text(env, "VITE_MAP_PMTILES_URL", defaults.mapPmtilesUrl),
    mapOnlineStyleUrl: text(env, "VITE_MAP_ONLINE_STYLE_URL", defaults.mapOnlineStyleUrl),
    stunUrls: list(env, "VITE_STUN_URLS"),
    recordingUrl: text(env, "VITE_RECORDING_URL", defaults.recordingUrl),
  };
}

export const config: AppConfig = readConfig(import.meta.env);

/**
 * The server uses a phone GPS point for a saved observation only if it arrived within this many
 * milliseconds of saving (server/app/config.py GPS_MATCH_WINDOW_SECONDS). Keep the two in step.
 */
export const GPS_MATCH_WINDOW_MS = 30_000;
