/** zod schemas mirroring server/app/schemas.py. JSON is camelCase. */
import { z } from "zod";

export const REVIEW_STATES = ["needs_review", "confirmed", "corrected", "dismissed", "more_info_requested"] as const;
export const REVIEW_ACTIONS = ["confirm", "correct", "dismiss", "request_more_info"] as const;
export const DOMAIN_NAMES = ["government", "insurance", "telecom", "emergency"] as const;

export const reviewStateSchema = z.enum(REVIEW_STATES);
export const reviewActionNameSchema = z.enum(REVIEW_ACTIONS);
export const domainNameSchema = z.enum(DOMAIN_NAMES);

export type ReviewState = z.infer<typeof reviewStateSchema>;
export type ReviewActionName = z.infer<typeof reviewActionNameSchema>;
export type DomainName = z.infer<typeof domainNameSchema>;

export const UNMAPPED_CLASS_KEY = "unmapped";

export const promptSpecSchema = z.object({
  phrase: z.string(),
  classKey: z.string(),
  label: z.string(),
  matchTerms: z.array(z.string()),
});

export const domainPackSchema = z.object({
  id: z.string(),
  name: z.string(),
  version: z.string(),
  prompts: z.array(promptSpecSchema),
  relevance: z.record(z.string(), z.string()),
  workflowItem: z.string(),
  workflowActions: z.array(z.string()),
  requiredInputs: z.array(z.string()),
  canConclude: z.array(z.string()),
  cannotConclude: z.array(z.string()),
});

export const askIntentExampleSchema = z.object({
  intent: z.string(),
  example: z.string(),
});

export const visionRulesSchema = z.object({
  modelId: z.string(),
  boxThreshold: z.number(),
  textThreshold: z.number(),
  roadUsers: z.array(promptSpecSchema),
});

export const domainPackSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  version: z.string(),
  promptCount: z.number(),
});

export const reviewActionSchema = z.object({
  id: z.string(),
  observationId: z.string(),
  action: reviewActionNameSchema,
  previousState: z.string().nullable(),
  newState: z.string().nullable(),
  previousClassKey: z.string().nullable(),
  newClassKey: z.string().nullable(),
  note: z.string().nullable(),
  reviewer: z.string(),
  createdAt: z.string().nullable(),
});

export const observationSchema = z.object({
  id: z.string(),
  sourceType: z.string(),
  captureSessionId: z.string().nullable(),
  observedAt: z.string(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  locationAccuracyM: z.number().nullable(),
  locationSource: z.string(),
  classKey: z.string().nullable(),
  label: z.string().nullable(),
  originalClassKey: z.string().nullable(),
  operatorNote: z.string().nullable(),
  reviewState: reviewStateSchema,
  isSynthetic: z.boolean(),
  evidenceUrl: z.string().nullable(),
});

export const observationDetailSchema = observationSchema.extend({
  inference: z.record(z.string(), z.unknown()).nullable().optional().transform((value) => value ?? null),
  detection: z.record(z.string(), z.unknown()).nullable().optional().transform((value) => value ?? null),
  reviewHistory: z.array(reviewActionSchema),
});

/** The `inference` and `detection` blobs on an observation detail are free-form; read what we show. */
export const bboxSchema = z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() });

export const storedDetectionSchema = z.object({
  label: z.string(),
  classKey: z.string().optional(),
  score: z.number(),
  bbox: bboxSchema,
});

export const storedInferenceSchema = z.object({
  inferenceId: z.string().nullable().optional(),
  modelProvider: z.string().nullable().optional(),
  modelName: z.string().nullable().optional(),
  modelVersion: z.string().nullable().optional(),
  computeDevice: z.string().nullable().optional(),
  promptSetId: z.string().nullable().optional(),
  promptSetVersion: z.string().nullable().optional(),
  inferenceMs: z.number().nullable().optional(),
});

export const inferenceStatusSchema = z.enum(["completed", "empty", "error", "not_configured"]);

export const detectionSchema = z.object({
  detectionId: z.string(),
  label: z.string(),
  classKey: z.string(),
  score: z.number(),
  bbox: bboxSchema,
  description: z.string().nullable().optional(),
  limitations: z.array(z.string()).default([]),
});

/** What POST /api/vision/infer-frame returns for one analysed frame. */
export const inferenceResultSchema = z.object({
  inferenceId: z.string(),
  captureSessionId: z.string().nullable().optional(),
  frameTimestamp: z.string(),
  model: z.object({ provider: z.string(), name: z.string(), version: z.string() }),
  computeDevice: z.string(),
  promptSetId: z.string(),
  promptSetVersion: z.string(),
  inferenceMs: z.number(),
  status: inferenceStatusSchema,
  detections: z.array(detectionSchema),
  frameSummary: z.string().nullable().optional(),
});

export type InferenceResult = z.infer<typeof inferenceResultSchema>;
export type Detection = z.infer<typeof detectionSchema>;
export type BBox = z.infer<typeof bboxSchema>;
export type StoredDetection = z.infer<typeof storedDetectionSchema>;
export type StoredInference = z.infer<typeof storedInferenceSchema>;

export const reviewResultSchema = z.object({ id: z.string(), reviewState: reviewStateSchema });

export const domainViewSchema = z.object({
  observationId: z.string(),
  domain: z.string(),
  packVersion: z.string(),
  relevance: z.string(),
  workflowItem: z.string(),
  workflowActions: z.array(z.string()),
  requiredInputs: z.array(z.string()),
  canConclude: z.array(z.string()),
  cannotConclude: z.array(z.string()),
});

export const askResponseSchema = z.object({
  answer: z.string(),
  intent: z.string(),
  observationIds: z.array(z.string()),
  inferenceIds: z.array(z.string()),
  limitations: z.array(z.string()),
});

export const visionHealthSchema = z.object({
  status: z.enum(["loading", "ready", "error", "not_configured"]),
  model: z.string(),
  device: z.string(),
  reason: z.string().optional(),
});

export const healthSchema = z.object({
  db: z.string(),
  vision: visionHealthSchema,
  publicAppUrl: z.string(),
  lanIp: z.string().nullable(),
  certCoversLanIp: z.boolean(),
  mapMode: z.string(),
});

export const demoResetResultSchema = z.object({ reset: z.boolean(), includeLiveCaptures: z.boolean() });

export const errorBodySchema = z.object({
  error: z.object({ code: z.string(), message: z.string(), requestId: z.string() }),
});

export const SESSION_STATUSES = ["created", "paired", "ended", "failed"] as const;
export const TRANSPORTS = ["webrtc_local", "relay", "prerecorded"] as const;

export const captureSessionCreatedSchema = z.object({
  sessionId: z.string(),
  pairingUrl: z.string(),
  pairingCode: z.string(),
  expiresAt: z.string(),
});

export const pairResultSchema = z.object({ sessionId: z.string(), phoneSecret: z.string() });

export const telemetryPointSchema = z.object({
  capturedAt: z.string().nullable(),
  receivedAt: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  accuracyM: z.number().nullable(),
  headingDeg: z.number().nullable(),
});

export const captureSessionStatusSchema = z.object({
  sessionId: z.string(),
  status: z.enum(SESSION_STATUSES),
  transport: z.enum(TRANSPORTS).nullable(),
  deviceLabel: z.string().nullable(),
  createdAt: z.string().nullable(),
  startedAt: z.string().nullable(),
  endedAt: z.string().nullable(),
  lastTelemetry: telemetryPointSchema.nullable(),
});

export type CaptureSessionCreated = z.infer<typeof captureSessionCreatedSchema>;
export type PairResult = z.infer<typeof pairResultSchema>;
export type TelemetryPoint = z.infer<typeof telemetryPointSchema>;
export type CaptureSessionStatus = z.infer<typeof captureSessionStatusSchema>;

export type DomainPack = z.infer<typeof domainPackSchema>;
export type DomainPackSummary = z.infer<typeof domainPackSummarySchema>;
export type AskIntentExample = z.infer<typeof askIntentExampleSchema>;
export type VisionRules = z.infer<typeof visionRulesSchema>;
export type PromptSpec = z.infer<typeof promptSpecSchema>;
export type ReviewAction = z.infer<typeof reviewActionSchema>;
export type Observation = z.infer<typeof observationSchema>;
export type ObservationDetail = z.infer<typeof observationDetailSchema>;
export type ReviewResult = z.infer<typeof reviewResultSchema>;
export type DomainView = z.infer<typeof domainViewSchema>;
export type AskResponse = z.infer<typeof askResponseSchema>;
export type HealthResponse = z.infer<typeof healthSchema>;
export type DemoResetResult = z.infer<typeof demoResetResultSchema>;

export interface ReviewRequest {
  action: ReviewActionName;
  newClassKey?: string;
  note?: string;
}

export interface AskRequest {
  sessionId?: string;
  domainPackId: string;
  question: string;
  selectedObservationId?: string;
}

export interface ObservationQuery {
  sessionId?: string;
  status?: ReviewState;
  includeSynthetic?: boolean;
  limit?: number;
  offset?: number;
}
