"""API and domain models. JSON is camelCase (CORE section 7)."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_serializer, model_validator
from pydantic.alias_generators import to_camel

ReviewState = Literal["needs_review", "confirmed", "corrected", "dismissed", "more_info_requested"]
ReviewActionName = Literal["confirm", "correct", "dismiss", "request_more_info"]
InferenceStatus = Literal["completed", "empty", "error", "not_configured"]
VisionStatus = Literal["loading", "ready", "error", "not_configured"]
DomainName = Literal["government", "insurance", "telecom", "emergency"]

UNMAPPED_CLASS_KEY = "unmapped"
CANDIDATE_LIMITATION = "Visual candidate only; requires human review."


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class PromptSpec(CamelModel):
    phrase: str
    class_key: str
    label: str
    match_terms: list[str] = []


class DomainPack(CamelModel):
    id: str
    name: str
    version: str
    prompts: list[PromptSpec]
    relevance: dict[str, str]
    workflow_item: str
    workflow_actions: list[str]
    required_inputs: list[str]
    can_conclude: list[str]
    cannot_conclude: list[str]


class DomainPackSummary(CamelModel):
    id: str
    name: str
    version: str
    prompt_count: int


class BBox(CamelModel):
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    width: float = Field(ge=0, le=1)
    height: float = Field(ge=0, le=1)


class ModelInfo(CamelModel):
    provider: str
    name: str
    version: str


class Detection(CamelModel):
    detection_id: str
    label: str
    class_key: str
    score: float
    bbox: BBox
    description: str | None = None
    limitations: list[str] = Field(default_factory=lambda: [CANDIDATE_LIMITATION])


class InferenceResult(CamelModel):
    inference_id: str
    capture_session_id: str | None = None
    frame_timestamp: str
    model: ModelInfo
    compute_device: str
    prompt_set_id: str
    prompt_set_version: str
    inference_ms: int
    status: InferenceStatus
    detections: list[Detection]
    frame_summary: str | None = None


class ReviewRequest(CamelModel):
    action: ReviewActionName
    new_class_key: str | None = None
    note: str | None = None

    @model_validator(mode="after")
    def correction_needs_a_class(self) -> "ReviewRequest":
        if self.action == "correct" and not (self.new_class_key or "").strip():
            raise ValueError("newClassKey is required when action is correct")
        return self


class CreatedObservation(CamelModel):
    id: str
    review_state: ReviewState


class ReviewResult(CamelModel):
    id: str
    review_state: ReviewState


class ReviewAction(CamelModel):
    id: str
    observation_id: str
    action: ReviewActionName
    previous_state: str | None
    new_state: str | None
    previous_class_key: str | None
    new_class_key: str | None
    note: str | None
    reviewer: str
    created_at: str | None


class ObservationSummary(CamelModel):
    id: str
    source_type: str
    capture_session_id: str | None
    observed_at: str
    latitude: float | None
    longitude: float | None
    location_accuracy_m: float | None
    location_source: str
    class_key: str | None
    label: str | None
    original_class_key: str | None
    operator_note: str | None
    review_state: ReviewState
    is_synthetic: bool
    evidence_url: str | None


class ObservationDetail(ObservationSummary):
    inference: dict | None = None
    detection: dict | None = None
    review_history: list[ReviewAction] = Field(default_factory=list)


class DomainView(CamelModel):
    observation_id: str
    domain: str
    pack_version: str
    relevance: str
    workflow_item: str
    workflow_actions: list[str]
    required_inputs: list[str]
    can_conclude: list[str]
    cannot_conclude: list[str]


class AskIntentExample(CamelModel):
    intent: str
    example: str


class VisionRules(CamelModel):
    """What the model is asked to find, for display. Public configuration, like the domain packs."""

    model_id: str
    box_threshold: float
    text_threshold: float
    road_users: list[PromptSpec]


class AskRequest(CamelModel):
    session_id: str | None = None
    domain_pack_id: str
    question: str
    selected_observation_id: str | None = None

    @field_validator("question")
    @classmethod
    def question_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("question must not be blank")
        return value


class AskResponse(CamelModel):
    answer: str
    intent: str
    observation_ids: list[str]
    inference_ids: list[str]
    limitations: list[str]


class VisionHealth(CamelModel):
    status: VisionStatus
    model: str
    device: str
    reason: str | None = None  # why loading failed, when status is "error"

    @model_serializer(mode="wrap")
    def omit_reason_when_absent(self, serialise):
        data = serialise(self)
        if data.get("reason") is None:
            data.pop("reason", None)
        return data


class HealthResponse(CamelModel):
    db: str
    vision: VisionHealth
    public_app_url: str
    lan_ip: str | None
    cert_covers_lan_ip: bool
    map_mode: str


class ErrorDetail(CamelModel):
    code: str
    message: str
    request_id: str


class ErrorBody(CamelModel):
    error: ErrorDetail


SessionStatus = Literal["created", "paired", "ended", "failed"]
TransportName = Literal["webrtc_local", "relay", "prerecorded"]


class CaptureSessionCreated(CamelModel):
    session_id: str
    pairing_url: str
    pairing_code: str
    expires_at: str


class PairRequest(CamelModel):
    token: str | None = None
    code: str | None = None
    device_label: str | None = None

    @model_validator(mode="after")
    def needs_token_or_code(self) -> "PairRequest":
        if not (self.token or self.code):
            raise ValueError("token or code is required")
        return self


class PairResult(CamelModel):
    session_id: str
    phone_secret: str


class TelemetryIn(CamelModel):
    captured_at: str | None = None
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    accuracy_m: float | None = Field(default=None, ge=0)
    heading_deg: float | None = Field(default=None, ge=0, le=360)


class TelemetryPoint(CamelModel):
    captured_at: str | None
    received_at: str
    latitude: float
    longitude: float
    accuracy_m: float | None
    heading_deg: float | None


class CaptureSessionStatus(CamelModel):
    session_id: str
    status: SessionStatus
    transport: TransportName | None
    device_label: str | None
    created_at: str | None
    started_at: str | None
    ended_at: str | None
    last_telemetry: TelemetryPoint | None
