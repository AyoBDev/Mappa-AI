import { readFileSync } from "node:fs";
import path from "node:path";
import type { DomainName, DomainPack, PromptSpec } from "@/lib/schemas";

/**
 * The server's own pack files, read from disk, so a test never types a version, a prompt count or a
 * class name: it uses whatever the packs say today.
 */
const PACKS_DIR = path.resolve(process.cwd(), "server/app/domain/packs");

function readJson<T>(fileName: string): T {
  return JSON.parse(readFileSync(path.join(PACKS_DIR, fileName), "utf-8")) as T;
}

export const REAL_PACKS: Record<DomainName, DomainPack> = {
  government: readJson<DomainPack>("government.json"),
  insurance: readJson<DomainPack>("insurance.json"),
  telecom: readJson<DomainPack>("telecom.json"),
  emergency: readJson<DomainPack>("emergency.json"),
};

export const REAL_ROAD_USERS: PromptSpec[] = readJson<{ prompts: PromptSpec[] }>("road_users.json").prompts;
