# Block B: Backend skeleton

Hours 2–4. Builds FastAPI, the database, seed data, domain packs, review, vision endpoint and Ask Mappa. Uses CORE §6 (data model) and §7 (API). Pairing/telemetry/signalling routes are Block D; leave them out here except the session table.

## Files to create

| File | Contents |
|---|---|
| `server/app/config.py` | One `Settings` object read from env (CORE §9). All thresholds, paths, TTLs live here. |
| `server/app/db.py` | `get_connection()`, `create_schema()` with the CORE §6 tables, `row_factory = sqlite3.Row`. WAL mode. |
| `server/app/schemas.py` | Pydantic models with camelCase aliases: `BBox`, `Detection`, `ModelInfo`, `InferenceResult`, `ObservationSummary`, `ObservationDetail`, `ReviewRequest`, `ReviewAction`, `DomainView`, `AskRequest`, `AskResponse`, `HealthResponse`, `ErrorBody`. `BBox` validates every value in 0..1. |
| `server/app/security.py` | `hash_secret(s) -> str` (SHA-256 hex), `new_token()`, `new_pairing_code()`, `original_client_ip(request)` (right-most `X-Forwarded-For`, else peer), `require_reviewer` FastAPI dependency (403 unless loopback). |
| `server/app/main.py` | App factory `create_app(settings, clock=None, vision_adapter=None)` (injection for tests), request-ID middleware, error handler producing `ErrorBody`, router registration, background model load on startup. |
| `server/app/seed.py` | Five synthetic observations D-001..D-005 (road surface damage, streetlight pole, drainage opening [state `confirmed`], utility cabinet, standing water). `is_synthetic=1`, `source_type=synthetic_demo`, coordinates around a clearly generic point near central Ilorin, labelled synthetic in `operator_note`. Use simple generated placeholder evidence (a flat navy JPEG with "DEMO / SYNTHETIC" text drawn by Pillow), never a real-looking photo. |
| `server/app/domain/packs/*.json` | Four packs (format below). |
| `server/app/domain/views.py` | `load_packs()`, `build_domain_view(observation_row, pack) -> DomainView`. Pure function, no DB writes. |
| `server/app/vision/adapter.py` | `class VisionAdapter(Protocol)`: `status` (`loading\|ready\|error\|not_configured`), `model_info() -> ModelInfo`, `compute_device: str`, `infer(image: PIL.Image.Image, prompts: list[PromptSpec]) -> list[RawDetection]`. `create_adapter(settings)` factory. |
| `server/app/vision/grounding_dino.py` | transformers implementation (use the threshold argument name recorded in Block A). Returns boxes normalised 0..1. |
| `server/app/vision/owlvit.py` | Same interface, OWL-ViT. |
| `server/app/vision/unavailable.py` | `status = "not_configured"`, `infer` returns `[]`. Never fake boxes. |
| `server/app/routes/vision.py` | `POST /api/vision/infer-frame` (reviewer). |
| `server/app/routes/observations.py` | list, detail, review, domain-view. (Create-from-capture is Block F.) |
| `server/app/routes/domain_packs.py`, `ask.py`, `demo.py`, `evidence.py` | As CORE §7. |
| `server/app/ask/intents.py` | Rule-based Ask Mappa (below). |
| `shared/ask_cases.json` | Test cases: `[{ question, expectedIntent, mustContain[] }]`, used by pytest now and vitest in Block I. |
| `shared/domain_view_cases.json` | `[{ observation, domain, expected }]` cases for the domain view, used by pytest now and vitest in Block I. |
| `server/tests/` | `conftest.py` (temp SQLite per test, fixed clock), `fakes.py` (`FakeVisionAdapter`), and the tests below. |

## Vision endpoint behaviour
- Model loads once at startup in a background thread; `/api/health` shows `loading` → `ready`/`error`.
- One inference at a time (a `threading.Lock`, acquired with `blocking=False`). Busy → `429` with code `busy`; the client treats it as a skipped tick.
- Resize so the long side ≤ 800 px before inference.
- Prompts come from the requested pack (≤ 6 phrases). Map each returned phrase to the pack's `class_key`/`label`; unknown → `classKey: "unmapped"`, label = raw phrase.
- Store one `vision_inferences` row and its `detections` rows for every call (no image stored). Status `empty` when zero detections.
- Every detection carries `limitations: ["Visual candidate only; requires human review."]`.

## Domain pack format

```json
{
  "id": "government", "name": "Government / Infrastructure", "version": "1.0.0",
  "prompts": [
    { "phrase": "pothole", "classKey": "road_surface_damage_candidate", "label": "possible pothole" },
    { "phrase": "cracked road", "classKey": "road_surface_damage_candidate", "label": "possible road crack" },
    { "phrase": "standing water", "classKey": "standing_water_candidate", "label": "possible standing water" },
    { "phrase": "drainage channel", "classKey": "drainage_candidate", "label": "drainage channel candidate" },
    { "phrase": "street light", "classKey": "streetlight_candidate", "label": "streetlight candidate" },
    { "phrase": "traffic sign", "classKey": "traffic_sign_candidate", "label": "traffic sign candidate" }
  ],
  "relevance": { "road_surface_damage_candidate": "Possible input to a road inspection queue.",
                 "default": "May be useful as a public-asset inventory or inspection candidate." },
  "workflowItem": "Infrastructure inspection candidate",
  "workflowActions": ["Add to inspection queue", "Request site visit"],
  "requiredInputs": ["Engineering inspection", "Asset register match", "Repeat observation over time"],
  "canConclude": ["A visual candidate was seen at this time and place"],
  "cannotConclude": ["Severity or engineering condition", "Whether repair is needed or done"]
}
```

Other packs (≤ 6 prompts each):
- **insurance:** building, building entrance, fence, roof, standing water, damaged wall. `cannotConclude` includes flood probability, premium, insured value, underwriting decision. `requiredInputs` includes property records, licensed hazard data, policy/portfolio data.
- **telecom:** utility pole, telecommunications cabinet, antenna, overhead cable, street light, building. `cannotConclude` includes signal strength, coverage, latency, dropped calls. `requiredInputs` includes RF/network telemetry from the operator or a measurement device.
- **emergency:** standing water, fallen tree, smoke, blocked road, debris, damaged road. `cannotConclude` includes declaring an incident, dispatching responders, route safety. `requiredInputs` includes verified incident feeds, authoritative road data, human dispatch oversight.

Domain view = `{ observationId, domain, packVersion, relevance (by classKey, else default), workflowItem, workflowActions, requiredInputs, canConclude, cannotConclude }`.

## Ask Mappa (rule-based, no LLM)

| Intent | Keywords (any) | Answer built from |
|---|---|---|
| `session_summary` | observed, summary, what has | counts by label and review state for the session (or all non-synthetic if no session), observation IDs |
| `needs_review` | review, pending, unreviewed | observations with `needs_review` |
| `by_category` | road, drainage, water, asset, category | observations grouped by classKey family |
| `insurer_needs` | insurer, insurance, property | insurance pack `requiredInputs` + `cannotConclude` + selected observation ID |
| `signal_quality` | signal, coverage, network, rf | answer starts "No." + telecom `cannotConclude` + `requiredInputs` |
| (none) | | list of the questions it can answer |

Templates only. Always return the IDs used. Count synthetic records separately and say so ("2 of these are synthetic demo records").

## Review rules
- `confirm` → `confirmed`; `dismiss` → `dismissed`; `request_more_info` → `more_info_requested`; `correct` requires `newClassKey` (422 otherwise) → `corrected`, updates `class_key`/`label`, never `original_class_key`.
- Every action appends one `review_actions` row with previous/new state and class.

## Demo reset
`{confirm:"RESET DEMO"}` required (else 400). Deletes rows with `is_synthetic=1` or `is_demo=1` (and their evidence/review rows), ends sessions, re-seeds. Live captures are deleted only when `includeLiveCaptures: true` is also sent.

## Tests first (write before the code, red → green → refactor)

Suggested order, so each step builds on the last:
1. `test_db.py`: `create_schema` creates all 7 tables; running it twice is safe.
2. `test_seed.py`: 5 records, all `is_synthetic=1` and `source_type=synthetic_demo`; D-003 is `confirmed`; others `needs_review`.
3. `test_security.py`: `hash_secret` is deterministic; `new_token`/`new_pairing_code` unique across 1,000 calls and the code is 6 digits; reviewer guard: loopback allowed, `X-Forwarded-For: 172.20.10.3` → 403, spoofed `X-Forwarded-For: 127.0.0.1, 172.20.10.3` → 403, no header + loopback peer → allowed.
4. `test_domain_packs.py`: all four packs load; each has ≤ 6 prompts; required `cannotConclude` items per pack (insurance: flood probability, premium, insured value, underwriting; telecom: signal strength, coverage, latency, dropped calls; emergency: declaring an incident, dispatching responders, route safety).
5. `test_domain_views.py`: parametrised over `shared/domain_view_cases.json`; for one observation, fetching all four views via the API leaves the DB row byte-identical; `observationId` always equals the requested id.
6. `test_vision_endpoint.py` (with `FakeVisionAdapter`): response validates against `InferenceResult`; every bbox value within 0..1; one inference row + N detection rows stored, no image stored; unknown phrase → `classKey: "unmapped"`; zero detections → status `empty`; `not_configured` adapter → zero detections and status `not_configured`; second call while the lock is held → 429 `busy`; adapter exception → status `error`, server stays up.
7. `test_review.py`: each action's state transition; `correct` without `newClassKey` → 422; `correct` updates `class_key`/`label` but never `original_class_key`; every action appends exactly one history row with previous/new values.
8. `test_ask.py`: parametrised over `shared/ask_cases.json`; `signal_quality` answer starts "No."; every cited ID exists; synthetic records are counted and named as synthetic; unknown question → list of supported questions.
9. `test_demo_reset.py`: no confirm → 400; wrong phrase → 400; with confirm, synthetic rows are recreated and a non-synthetic observation survives; with `includeLiveCaptures` it is removed.
10. `test_health.py`: reports vision `loading` then `ready` (fake adapter), and `mapMode`.
11. `test_model_real.py` (`@pytest.mark.model`, opt-in): real grounding-dino-tiny on one photo returns a valid `InferenceResult`.

## Exit checks
- [ ] All tests above written first and passing: `uv run pytest 2>&1 | tail -20`.
- [ ] `uv run pytest -m model` passes on the laptop (real model).
- [ ] Manual: `uv run uvicorn app.main:app --host 127.0.0.1 --port 8000`, then `curl -F frame=@<photo>.jpg -F captureSessionId=test -F frameTimestamp=2026-12-18T10:00:00Z -F domainPackId=government http://127.0.0.1:8000/api/vision/infer-frame` returns real boxes.
