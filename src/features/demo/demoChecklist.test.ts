import { describe, expect, it } from "vitest";
import type { HealthResponse } from "@/lib/schemas";
import { allRequiredChecksPass, buildChecklist, type ChecklistInputs } from "./demoChecklist";

const HEALTH: HealthResponse = {
  db: "ok",
  vision: { status: "ready", model: "grounding-dino-tiny", device: "mps" },
  publicAppUrl: "https://192.168.0.10:5173",
  lanIp: "192.168.0.10",
  certCoversLanIp: true,
  mapMode: "offline",
};

const ALL_GOOD: ChecklistInputs = {
  health: HEALTH,
  healthError: null,
  warmUp: { state: "done", inferenceMs: 1100, device: "mps" },
  clipAvailable: true,
  mapFilePresent: true,
  transportLabel: "No session yet",
};

function rowFor(inputs: ChecklistInputs, id: string) {
  const row = buildChecklist(inputs).find((candidate) => candidate.id === id);
  if (!row) throw new Error(`no row ${id}`);
  return row;
}

describe("the demo checklist", () => {
  it("passes every row when everything is ready", () => {
    const rows = buildChecklist(ALL_GOOD);
    expect(rows.map((row) => row.state)).toEqual(rows.map(() => "pass"));
    expect(allRequiredChecksPass(rows)).toBe(true);
  });

  it("lists the pre-flight checks in order", () => {
    expect(buildChecklist(ALL_GOOD).map((row) => row.id)).toEqual([
      "database",
      "model",
      "warm",
      "certificate",
      "map",
      "phone_url",
      "transport",
      "clip",
    ]);
  });

  it("says fail, in plain words, for each thing that is wrong", () => {
    const broken: ChecklistInputs = {
      ...ALL_GOOD,
      health: { ...HEALTH, db: "error", certCoversLanIp: false, publicAppUrl: "", vision: { ...HEALTH.vision, status: "error", reason: "weights missing" } },
      warmUp: { state: "idle" },
      mapFilePresent: false,
    };
    for (const id of ["database", "model", "warm", "certificate", "map", "phone_url"]) {
      expect(rowFor(broken, id).state, id).toBe("fail");
    }
    expect(rowFor(broken, "model").detail).toContain("weights missing");
    expect(rowFor(broken, "certificate").detail).toContain("192.168.0.10");
    expect(rowFor(broken, "map").detail).toContain("public/maps/ilorin.pmtiles");
    expect(allRequiredChecksPass(buildChecklist(broken))).toBe(false);
  });

  it("fails every server check, naming the cause once, when the server cannot be reached", () => {
    const unreachable: ChecklistInputs = { ...ALL_GOOD, health: null, healthError: "Could not reach the Mappa server." };
    for (const id of ["database", "model", "certificate", "phone_url"]) {
      const row = rowFor(unreachable, id);
      expect(row.state, id).toBe("fail");
      expect(row.detail).toBe("Could not reach the Mappa server.");
    }
  });

  it("shows checking, not fail, while the server has not answered yet", () => {
    const waiting: ChecklistInputs = { ...ALL_GOOD, health: null, healthError: null };
    expect(rowFor(waiting, "database").state).toBe("checking");
    expect(allRequiredChecksPass(buildChecklist(waiting))).toBe(false);
  });

  it("calls a model that is still loading a fail", () => {
    const loading: ChecklistInputs = { ...ALL_GOOD, health: { ...HEALTH, vision: { ...HEALTH.vision, status: "loading" } } };
    expect(rowFor(loading, "model").state).toBe("fail");
    expect(rowFor(loading, "model").detail).toMatch(/still loading/i);
  });

  it("tracks the warm-up: not run, running, done, failed", () => {
    expect(rowFor({ ...ALL_GOOD, warmUp: { state: "idle" } }, "warm").state).toBe("fail");
    expect(rowFor({ ...ALL_GOOD, warmUp: { state: "running" } }, "warm").state).toBe("checking");
    const done = rowFor({ ...ALL_GOOD, warmUp: { state: "done", inferenceMs: 1234, device: "mps" } }, "warm");
    expect(done.state).toBe("pass");
    expect(done.detail).toContain("1234 ms");
    const failed = rowFor({ ...ALL_GOOD, warmUp: { state: "failed", message: "No photos in public/demo/photos" } }, "warm");
    expect(failed.state).toBe("fail");
    expect(failed.detail).toBe("No photos in public/demo/photos");
  });

  it("does not need the map file when the map is online", () => {
    const online: ChecklistInputs = { ...ALL_GOOD, health: { ...HEALTH, mapMode: "online" }, mapFilePresent: false };
    expect(rowFor(online, "map").state).toBe("pass");
    expect(rowFor(online, "map").detail).toMatch(/internet/i);
  });

  it("treats the prerecorded clip as optional: missing is a fail but does not block the run", () => {
    const noClip: ChecklistInputs = { ...ALL_GOOD, clipAvailable: false };
    const clip = rowFor(noClip, "clip");
    expect(clip.state).toBe("fail");
    expect(clip.optional).toBe(true);
    expect(clip.detail).toBe("Add a real clip at public/demo/clip.mp4");
    expect(allRequiredChecksPass(buildChecklist(noClip))).toBe(true);
  });

  it("shows the current transport as information", () => {
    const row = rowFor({ ...ALL_GOOD, transportLabel: "WebRTC (local)" }, "transport");
    expect(row.state).toBe("pass");
    expect(row.detail).toBe("WebRTC (local)");
  });
});
