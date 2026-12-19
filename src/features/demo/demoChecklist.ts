import { MISSING_CLIP_MESSAGE } from "@/features/stream/prerecordedSource";
import type { HealthResponse } from "@/lib/schemas";
import type { WarmUpState } from "./warmUp";

export type CheckState = "pass" | "fail" | "checking";

export interface CheckRow {
  id: string;
  label: string;
  state: CheckState;
  detail: string;
  /** A fallback: a fail here does not stop the demo. */
  optional?: boolean;
}

export interface ChecklistInputs {
  health: HealthResponse | null;
  healthError: string | null;
  warmUp: WarmUpState;
  /** null while checking. */
  clipAvailable: boolean | null;
  mapFilePresent: boolean | null;
  transportLabel: string;
}

const MAP_FILE_PATH = "public/maps/ilorin.pmtiles";
const ONLINE_MAP_MODE = "online";

const row = (id: string, label: string, state: CheckState, detail: string, optional = false): CheckRow => ({
  id,
  label,
  state,
  detail,
  ...(optional ? { optional } : {}),
});

/** Rows that depend on /api/health: while it has not answered they are "checking", and if it failed they fail. */
function fromHealth(
  inputs: ChecklistInputs,
  id: string,
  label: string,
  judge: (health: HealthResponse) => { pass: boolean; detail: string },
): CheckRow {
  if (inputs.healthError) return row(id, label, "fail", inputs.healthError);
  if (!inputs.health) return row(id, label, "checking", "Checking…");
  const { pass, detail } = judge(inputs.health);
  return row(id, label, pass ? "pass" : "fail", detail);
}

function modelRow(inputs: ChecklistInputs): CheckRow {
  return fromHealth(inputs, "model", "AI model ready", ({ vision }) => {
    if (vision.status === "ready") return { pass: true, detail: `${vision.model} on ${vision.device}` };
    if (vision.status === "loading") return { pass: false, detail: "The model is still loading." };
    if (vision.status === "not_configured") return { pass: false, detail: "No AI model is configured." };
    return { pass: false, detail: `The model failed to load${vision.reason ? `: ${vision.reason}` : "."}` };
  });
}

function warmRow({ warmUp }: ChecklistInputs): CheckRow {
  const label = "AI model warm";
  switch (warmUp.state) {
    case "idle":
      return row("warm", label, "fail", 'Not run yet. Press "Run test inference".');
    case "running":
      return row("warm", label, "checking", "Running a test inference…");
    case "done":
      return row("warm", label, "pass", `Test inference took ${warmUp.inferenceMs} ms on ${warmUp.device}`);
    case "failed":
      return row("warm", label, "fail", warmUp.message);
  }
}

function mapRow(inputs: ChecklistInputs): CheckRow {
  const label = "Map file present";
  if (inputs.health?.mapMode === ONLINE_MAP_MODE) return row("map", label, "pass", "Online map mode: needs internet.");
  if (inputs.mapFilePresent === null) return row("map", label, "checking", "Checking…");
  return inputs.mapFilePresent
    ? row("map", label, "pass", MAP_FILE_PATH)
    : row("map", label, "fail", `Map file missing: ${MAP_FILE_PATH}`);
}

function clipRow({ clipAvailable }: ChecklistInputs): CheckRow {
  const label = "Prerecorded clip (fallback)";
  if (clipAvailable === null) return row("clip", label, "checking", "Checking…", true);
  return clipAvailable
    ? row("clip", label, "pass", "public/demo/clip.mp4", true)
    : row("clip", label, "fail", MISSING_CLIP_MESSAGE, true);
}

export function buildChecklist(inputs: ChecklistInputs): CheckRow[] {
  return [
    fromHealth(inputs, "database", "Database reachable", ({ db }) => ({
      pass: db === "ok",
      detail: db === "ok" ? "Database is reachable." : "The database is not reachable.",
    })),
    modelRow(inputs),
    warmRow(inputs),
    fromHealth(inputs, "certificate", "Certificate covers the LAN IP", ({ certCoversLanIp, lanIp }) => ({
      pass: certCoversLanIp,
      detail: certCoversLanIp
        ? `Covers ${lanIp}`
        : `Does not cover ${lanIp ?? "the laptop's address"}. Run scripts/make_cert.sh.`,
    })),
    mapRow(inputs),
    fromHealth(inputs, "phone_url", "Phone URL", ({ publicAppUrl }) => ({
      pass: publicAppUrl !== "",
      detail: publicAppUrl || "The app URL is not set. Start the app with scripts/dev.sh.",
    })),
    row("transport", "Current transport", "pass", inputs.transportLabel),
    clipRow(inputs),
  ];
}

/** True when nothing required is failing or still being checked (the prerecorded clip is optional). */
export function allRequiredChecksPass(rows: CheckRow[]): boolean {
  return rows.filter((checked) => !checked.optional).every((checked) => checked.state === "pass");
}
