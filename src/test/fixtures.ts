import type { Observation, ObservationDetail, ReviewAction, DomainPack, DomainView } from "@/lib/schemas";

export function makeObservation(overrides: Partial<Observation> = {}): Observation {
  return {
    id: "D-001",
    sourceType: "synthetic_demo",
    captureSessionId: null,
    observedAt: "2026-12-18T10:00:00Z",
    latitude: 8.4974,
    longitude: 4.5427,
    locationAccuracyM: null,
    locationSource: "manual",
    classKey: "road_surface_damage_candidate",
    label: "possible pothole",
    originalClassKey: "road_surface_damage_candidate",
    operatorNote: "DEMO / SYNTHETIC record.",
    reviewState: "needs_review",
    isSynthetic: true,
    evidenceUrl: "/api/evidence/E-D-001",
    ...overrides,
  };
}

export function makeReviewAction(overrides: Partial<ReviewAction> = {}): ReviewAction {
  return {
    id: "R1",
    observationId: "D-001",
    action: "confirm",
    previousState: "needs_review",
    newState: "confirmed",
    previousClassKey: "road_surface_damage_candidate",
    newClassKey: "road_surface_damage_candidate",
    note: null,
    reviewer: "demo-reviewer",
    createdAt: "2026-12-18T10:05:00Z",
    ...overrides,
  };
}

export function makeDetail(overrides: Partial<ObservationDetail> = {}): ObservationDetail {
  return {
    ...makeObservation(),
    inference: null,
    detection: null,
    reviewHistory: [],
    ...overrides,
  };
}

export function makePack(overrides: Partial<DomainPack> = {}): DomainPack {
  return {
    id: "government",
    name: "Government / Infrastructure",
    version: "1.1.0",
    prompts: [
      { phrase: "pothole", classKey: "road_surface_damage_candidate", label: "possible pothole", matchTerms: ["pothole"] },
      { phrase: "street light", classKey: "streetlight_candidate", label: "streetlight candidate", matchTerms: ["lamp"] },
    ],
    relevance: {},
    workflowItem: "Inspection item",
    workflowActions: [],
    requiredInputs: [],
    canConclude: [],
    cannotConclude: [],
    ...overrides,
  };
}

export function makeDomainView(overrides: Partial<DomainView> = {}): DomainView {
  return {
    observationId: "D-001",
    domain: "government",
    packVersion: "1.1.0",
    relevance: "Government relevance text.",
    workflowItem: "Government workflow item",
    workflowActions: ["Schedule inspection"],
    requiredInputs: ["Site photo"],
    canConclude: ["A visual candidate was recorded"],
    cannotConclude: ["Repair cost"],
    ...overrides,
  };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
