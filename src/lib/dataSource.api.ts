import { z } from "zod";
import { apiFetch, jsonInit, type FetchFn } from "./api";
import type { DataSource } from "./dataSource";
import {
  askIntentExampleSchema,
  askResponseSchema,
  domainPackSchema,
  domainPackSummarySchema,
  domainViewSchema,
  observationDetailSchema,
  observationSchema,
  reviewResultSchema,
  visionRulesSchema,
  type AskRequest,
  type DomainName,
  type ObservationQuery,
  type ReviewRequest,
} from "./schemas";

function queryString(query: ObservationQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

/** Talks to the FastAPI backend and validates every response with zod. */
export class ApiDataSource implements DataSource {
  readonly mode = "live" as const;

  constructor(private readonly fetchFn: FetchFn = (...args) => fetch(...args)) {}

  listObservations(query: ObservationQuery) {
    return apiFetch(this.fetchFn, `/api/observations${queryString(query)}`, z.array(observationSchema));
  }

  getObservation(id: string) {
    return apiFetch(this.fetchFn, `/api/observations/${encodeURIComponent(id)}`, observationDetailSchema);
  }

  review(id: string, request: ReviewRequest) {
    return apiFetch(
      this.fetchFn,
      `/api/observations/${encodeURIComponent(id)}/review`,
      reviewResultSchema,
      jsonInit("POST", request),
    );
  }

  getDomainView(id: string, domain: DomainName) {
    return apiFetch(
      this.fetchFn,
      `/api/observations/${encodeURIComponent(id)}/domain-view?domain=${domain}`,
      domainViewSchema,
    );
  }

  listDomainPacks() {
    return apiFetch(this.fetchFn, "/api/domain-packs", z.array(domainPackSummarySchema));
  }

  getDomainPack(id: string) {
    return apiFetch(this.fetchFn, `/api/domain-packs/${encodeURIComponent(id)}`, domainPackSchema);
  }

  ask(request: AskRequest) {
    return apiFetch(this.fetchFn, "/api/ask", askResponseSchema, jsonInit("POST", request));
  }

  listAskIntents() {
    return apiFetch(this.fetchFn, "/api/ask/intents", z.array(askIntentExampleSchema));
  }

  getVisionRules() {
    return apiFetch(this.fetchFn, "/api/vision/rules", visionRulesSchema);
  }

  evidenceUrl(evidenceId: string): string {
    return `/api/evidence/${encodeURIComponent(evidenceId)}`;
  }
}
