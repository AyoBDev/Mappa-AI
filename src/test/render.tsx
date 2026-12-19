import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import type { DataSource } from "@/lib/dataSource";
import { DataSourceProvider } from "@/lib/DataSourceProvider";
import { makeDetail, makeDomainView, makeObservation, makePack } from "./fixtures";

export type FakeDataSource = { [K in keyof DataSource]: DataSource[K] extends (...args: never[]) => unknown ? ReturnType<typeof vi.fn<DataSource[K]>> : DataSource[K] };

/** A DataSource whose methods are vi.fn() with sensible defaults; override per test. */
export function makeFakeDataSource(overrides: Partial<DataSource> = {}): FakeDataSource {
  const source: DataSource = {
    mode: "live",
    listObservations: async () => [makeObservation()],
    getObservation: async () => makeDetail(),
    review: async (id) => ({ id, reviewState: "confirmed" }),
    getDomainView: async (_id, domain) => makeDomainView({ domain }),
    listDomainPacks: async () => [{ id: "government", name: "Government / Infrastructure", version: "1.1.0", promptCount: 2 }],
    getDomainPack: async () => makePack(),
    ask: async () => ({ answer: "ok", intent: "session_summary", observationIds: [], inferenceIds: [], limitations: [] }),
    listAskIntents: async () => [{ intent: "needs_review", example: "Which observations need review?" }],
    getVisionRules: async () => ({ modelId: "example-model", boxThreshold: 0.3, textThreshold: 0.25, roadUsers: [] }),
    evidenceUrl: (evidenceId) => `/api/evidence/${evidenceId}`,
    ...overrides,
  };
  const fake: Record<string, unknown> = { mode: source.mode };
  for (const [key, value] of Object.entries(source)) {
    fake[key] = typeof value === "function" ? vi.fn(value as (...args: never[]) => unknown) : value;
  }
  return fake as unknown as FakeDataSource;
}

export function renderWithSource(ui: ReactElement, source: FakeDataSource = makeFakeDataSource(), route = "/") {
  const result = render(
    <MemoryRouter initialEntries={[route]}>
      <DataSourceProvider source={source as unknown as DataSource}>{ui}</DataSourceProvider>
    </MemoryRouter>,
  );
  return { ...result, source };
}
