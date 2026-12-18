---
title: "MAPPA: 24-Hour Hackathon Build Spec"
version: "3.0 (supersedes v2 for the build; v2 remains the product vision)"
date: "18 December 2026"
target_machine: "Apple M2 MacBook, 16 GB RAM, macOS"
repo: "/Users/ayob/Documents/Kwara AI (existing Vite + React 19 + Tailwind v4 brand design system)"
---

# 0. Read this first

You are the implementation agent. The hackathon starts in about 24 hours. There is one solo founder, one laptop (Apple M2, 16 GB) and one phone. This document replaces v2 as the build instruction. v2 (`Mappa_Infrastructure_Platform_Live_Vision_Agent_Spec_v2.md`) is still the product vision and the honesty rules. Where they conflict, **this document wins**.

The one thing that must work:

**Phone camera → live video on laptop → real AI boxes on sampled frames → save one as an evidence-backed observation on a map → human review → same observation seen through 4 domain lenses.**

Everything else is secondary. If you are running out of time, cut from the bottom of the priority list in Section 9, never from the honesty rules in Section 2.

## 0.1 Working rules

1. Do not ask the founder routine implementation questions. Decide, record it in `DECISIONS.md`, and continue.
2. The folder is not a git repo yet. First action: `git init`, add `worktrees/`, `node_modules/`, `.venv/`, `server/data/`, `.env` to `.gitignore`, commit the existing design system as the baseline commit. Then work on a branch.
3. Keep the existing package manager for the frontend (npm, there is a `package-lock.json`). Use `uv` for Python.
4. Reuse the existing brand components in `src/components/ui` and `src/components/brand`. Do not install a second component library.
5. Do not create accounts, accept terms or enter credentials on the founder's behalf. Where a step needs an account (LiveKit Cloud), write the exact steps in the README and stop at that point for the founder.
6. Every hour or so, the app must still start and the last working feature must still work. Commit after each phase.
7. Before reporting done: `npm run typecheck`, `npm run build`, `npm test` (vitest), `uv run pytest`. Fix failures.
8. Final report: what works, what is simulated, what needs credentials, how to pair a phone, how to run the demo, known limitations. Be exact. Do not round "mostly works" up to "works".

---

# 1. What changed from v2 and why (review summary)

| # | v2 said | v3 says | Why |
|---|---|---|---|
| 1 | Next.js + TypeScript | **Keep the existing Vite + React + TS + Tailwind v4 app** | The brand design system already exists here. A Next.js migration costs hours and gains nothing for a demo. v2 itself says "reuse the existing stack". |
| 2 | Next.js API routes + separate Python vision worker | **One Python FastAPI server** for API, vision, storage and LiveKit tokens | One backend process, one language, fewer moving parts for a solo founder. The vision code stays behind an adapter so it can be split out later. |
| 3 | PostgreSQL + PostGIS + Supabase (Auth, Storage, Realtime) | **SQLite file + JPEGs on local disk**, plain lat/lon columns | No accounts, no network dependency, no migrations server. Schema is written so it can move to Postgres/PostGIS later. Nothing in the 4-minute demo needs spatial SQL. |
| 4 | 10 tables incl. `devices`, `assets`, `assertions`, `domain_assessments` | **7 tables** (Section 5). Assets/assertions deferred. Domain views computed at read time from pack JSON | Assets and assertions never appear on screen in the demo script. Computing domain views at read time also guarantees the observation is never mutated by a domain switch. |
| 5 | GroundingDINO, `VISION_DEVICE=cpu`, < 2.5 s target | **`IDEA-Research/grounding-dino-tiny` via Hugging Face `transformers` on Apple MPS**, benchmarked in hour 1, with **OWL-ViT** as the documented fallback | GroundingDINO-base on CPU is too slow for the 2.5 s target. Tiny on the M2 GPU (MPS) is the realistic laptop option. The official GroundingDINO repo needs CUDA ops; the `transformers` port does not. |
| 6 | Boxes drawn over the live video, with alignment logic | **Boxes drawn on an "AI view" panel showing the exact frame that was analysed** | Removes the whole timestamp-alignment problem. Boxes can never sit on the wrong imagery. This is the honest version and it is simpler. |
| 7 | Phone reaches the laptop "over HTTPS" (unspecified) | **Cloudflare quick tunnel** (`cloudflared`) in front of the Vite dev server | Phones need HTTPS for camera and GPS. A quick tunnel needs no account. Video goes phone → LiveKit Cloud directly, so the tunnel only carries the page and API calls. |
| 8 | Telemetry endpoint had no auth | **Phone gets a per-session secret at pairing**; telemetry requires it | Otherwise anyone with the tunnel URL can post fake GPS. |
| 9 | "One protected demo reviewer account" | **Reviewer routes only accept requests that did not come through the tunnel** (no `Cf-Connecting-IP` header) | Hackathon-grade, zero-setup protection: the desktop uses `localhost`, the phone uses the tunnel. Documented as not production auth. |
| 10 | "Ask Mappa" (LLM implied) | **Rule-based Ask Mappa**: fixed intents, answers built from DB rows, always cites IDs | Grounded by construction, works offline, no API key, cannot hallucinate. An LLM layer is a post-hackathon option. |
| 11 | Assumed an outdoor road scene | **Plan for an indoor venue**: low-accuracy GPS, a manual location fallback, and printed photos of real Ilorin scenes as the target | Hackathon halls are indoors. GPS will be poor and there is no road. Pointing a live phone at a labelled printed photo is honest live inference. |
| 12 | ONNX Runtime note: "no WebGPU on Safari/iOS" | **Removed** | In-browser inference is not in this build, and that compatibility claim is likely out of date. |
| 13 | Lint required | **Typecheck + build + tests**; do not add ESLint now | The repo has no linter. Adding one is time spent on something judges never see. |
| 14 | Status colours not specified | **No new colours**. States use text + fill + pattern from existing tokens (Section 7) | The brand rules forbid colours outside the tokens, including red/amber. |

---

# 2. Honesty rules (non-negotiable, carried over from v2)

1. Never draw a box the model did not return. No canned or animated detections in live mode.
2. Show model name, device (mps/cpu), inference ms and score on every AI result. Call it "model score", not "probability" or "confidence".
3. AI output is a **candidate**. Every saved observation starts as `needs_review`.
4. Empty result: show "No supported detections on this analysed frame". Never present it as "scene is safe".
5. Never show `LIVE` unless frames are actually arriving (checked by the video element's frame callback within the last 2 s).
6. Seed data is visibly marked `DEMO / SYNTHETIC` everywhere it appears (list, map marker, detail page). Seed coordinates are labelled synthetic.
7. Manual location is labelled `MANUAL LOCATION`. Never fabricate GPS.
8. Fallback video (WebSocket relay or prerecorded clip) is labelled `DEMO FALLBACK` / `PRERECORDED DEMO CLIP` for the whole time it is on screen.
9. No audio. No face, plate or person identification. No raw video storage: only frames the operator chooses to save.
10. Insurance view never shows a risk score or premium. Telecom view never claims signal/RF quality. Emergency view never declares an incident or dispatches. No claims of any official integration.

---

# 3. Architecture

```
┌─────────── Phone (Safari / Chrome) ───────────┐
│ https://<random>.trycloudflare.com/capture/:t  │
│  getUserMedia (rear, no audio)                 │
│  watchPosition                                 │
└──────┬───────────────────────────┬─────────────┘
       │ WebRTC video (direct)     │ HTTPS: pair, telemetry
       ▼                           ▼
 ┌──────────────┐        ┌─────────────────────┐
 │ LiveKit Cloud│        │ cloudflared tunnel   │
 └──────┬───────┘        └─────────┬───────────┘
        │ video                     ▼
        │              ┌──────────────────────────────┐
        │              │ Vite dev server :5173          │
        │              │  proxies /api → :8000          │
        │              └─────────┬────────────────────┘
        ▼                        ▼
 ┌───────────────────────────────────────────────┐
 │ Laptop browser: http://localhost:5173/command  │
 │  LiveKit subscriber → <video>                  │
 │  FrameSampler (1 fps, one in flight) ──POST──┐ │
 └──────────────────────────────────────────────┼─┘
                                                ▼
                     ┌────────────────────────────────────┐
                     │ FastAPI :8000 (uv, Python 3.12)     │
                     │  routes: sessions, pairing,         │
                     │  telemetry, vision, observations,   │
                     │  review, domain packs, ask, demo    │
                     │  VisionAdapter → GroundingDINO tiny │
                     │  SQLite: server/data/mappa.db       │
                     │  JPEGs:  server/data/evidence/      │
                     └────────────────────────────────────┘
```

Key points:

- The desktop opens `http://localhost:5173`. The phone opens the tunnel URL. Both hit the same Vite server, which proxies `/api` to FastAPI.
- Video never passes through the tunnel or FastAPI. It goes phone → LiveKit Cloud → desktop.
- The desktop samples frames from its own `<video>` element and posts them to FastAPI. Only one request is in flight at a time; if the previous inference has not returned, the tick is skipped. This is the "drop stale frames" rule, implemented by backpressure.
- All internet dependencies at demo time: LiveKit Cloud, the tunnel, map tiles. Plan the network (Section 10).

## 3.1 Tech choices

| Layer | Choice | Notes |
|---|---|---|
| Frontend | Existing Vite 8 + React 19 + TS + Tailwind v4 | add `react-router-dom`, `livekit-client`, `maplibre-gl`, `qrcode.react`, `zod`, `vitest` |
| Map tiles | OpenFreeMap style `https://tiles.openfreemap.org/styles/liberty` | Free, no key, OSM-based. Keep the OSM attribution visible. Never use `tile.openstreetmap.org`. Put the URL in config. |
| Backend | FastAPI + Uvicorn, Pydantic v2, `sqlite3` (stdlib) or SQLModel | Python **3.12** pinned with uv. The machine's default Python 3.15 may not have PyTorch wheels yet. |
| Vision | `torch` (MPS), `transformers`, `Pillow` | Model `IDEA-Research/grounding-dino-tiny`. Fallback `google/owlvit-base-patch32`. Check each model card's licence when downloading; record it in `THIRD_PARTY_NOTICES.md`. |
| Video | LiveKit Cloud + `livekit-client` (browser) + `livekit-api` (Python, token minting + room deletion) | Founder creates the LiveKit Cloud project. Check the current free-tier limits on livekit.io; do not assume them. |
| HTTPS for phone | `cloudflared tunnel --url http://localhost:5173` | No account needed. URL changes every run (handled by `scripts/dev.sh`). |
| Tests | `vitest` (frontend), `pytest` + `httpx` TestClient (backend) | |

## 3.2 Repository layout to add

```
docs/                     this spec
server/
  pyproject.toml          uv project, python = "==3.12.*"
  app/
    main.py               FastAPI app, router registration, CORS for localhost only
    config.py             all env/config values in one place
    db.py                 SQLite connection + schema creation + seed
    security.py           token generation/hashing, tunnel detection
    routes/               sessions.py, telemetry.py, vision.py, observations.py,
                          domain_packs.py, ask.py, demo.py
    vision/
      adapter.py          VisionAdapter protocol + factory
      grounding_dino.py   transformers implementation
      owlvit.py           fallback implementation
      unavailable.py      returns status "not_configured" (never fake boxes)
    domain/
      packs/              government.json, insurance.json, telecom.json, emergency.json
      views.py            build a domain view from an observation + pack
    ask/
      intents.py          rule-based Ask Mappa
  data/                   gitignored: mappa.db, evidence/*.jpg
  tests/
  scripts/benchmark_model.py
scripts/dev.sh            starts FastAPI, Vite, cloudflared; prints the phone URL
src/
  pages/                  Landing, Command, Capture, Pair, ObservationDetail, Demo
  features/
    pairing/ stream/ vision/ observations/ map/ domains/ ask/
  lib/api.ts              typed fetch client + zod schemas
  config.ts               frontend constants (sample interval, URLs)
.env.example
DECISIONS.md
THIRD_PARTY_NOTICES.md
```

Keep business logic out of React components and route handlers: put it in `features/*/` hooks/services and `server/app/*` modules.

---

# 4. Pairing, phone capture and streaming

## 4.1 Pairing flow

1. Desktop clicks **Connect phone** → `POST /api/capture-sessions`.
2. Server creates a session: random room name `mappa-<12 random chars>`, a pairing token (`secrets.token_urlsafe(24)`), and a 6-digit pairing code. It stores **SHA-256 hashes only**. Expiry: 10 minutes.
3. Response gives the desktop `pairingUrl = {PUBLIC_APP_URL}/capture/{token}` and the code. Desktop shows a QR code (`qrcode.react`) and the code in large type.
4. Phone opens the URL (or goes to `/pair` and types the code).
5. Phone shows "Join *Mappa session*?" with a privacy note (camera only, no audio, location for map, video not recorded) and a **Join** button. Permissions are requested from this tap (iOS needs a user gesture).
6. `POST /api/capture-sessions/pair` with token or code → server checks hash, expiry and that it has not been used, marks it used, and returns:
   - `livekitUrl`, a publish-only LiveKit token (TTL 2 h, identity `phone-<session>`, `canPublish: true`, `canSubscribe: false`)
   - `phoneSecret`: a new random secret for telemetry (hash stored)
7. Phone publishes its camera track. Desktop polls `GET /api/capture-sessions/{id}` every 2 s (no websocket needed) and fetches a subscribe-only viewer token once status is `paired`.
8. Desktop shows `LIVE` only when the subscribed video track is producing frames (`requestVideoFrameCallback`, last frame < 2 s ago).

Rules:
- Pairing code: max 5 failed attempts per session, then the session is `failed`.
- Expired or reused token → 410 with a clear phone message ("This link has expired. Ask for a new code.").
- **Stop session** (desktop) → status `ended`, server deletes the LiveKit room via `livekit-api`, phone sees "Session ended" on its next telemetry response (403) or LiveKit disconnect event.

## 4.2 Phone capture page `/capture/:token`

Mobile-first, brand styled (Section 7). Shows:
- Session name, Join button, permission explanation.
- Rear camera preview: `<video playsinline muted autoplay>`. Constraints: `{ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 20, max: 24 } } }`. Use the negotiated resolution and show it.
- Stream status pill: Connecting / Live / Reconnecting / Stopped (from LiveKit `ConnectionState`).
- GPS status pill: Acquiring / Located / Low accuracy (> 50 m) / Unavailable, with lat/lon/accuracy as small text.
- A visible "Camera is on" indicator while publishing.
- Pause / Resume (mute/unmute the track) and Stop.
- Screen Wake Lock (`navigator.wakeLock.request("screen")`) while live, if supported. Re-request on `visibilitychange`.
- Camera denied → clear instructions for iOS Settings › Safari › Camera and for Chrome site settings. Do not claim connected.
- GPS state is independent of camera state. Camera can be live with location unavailable.

Note: v2 put a Capture Observation button on the phone. **Drop it for this build.** Capture happens on the desktop, from the analysed frame. One capture path is less code and fewer failure modes.

## 4.3 Telemetry

- `navigator.geolocation.watchPosition` with `enableHighAccuracy: true`.
- Send to `POST /api/capture-sessions/{id}/telemetry` (header `X-Phone-Secret`) at most every 5 s, or sooner if moved > 10 m. Body: `capturedAt` (phone clock), `latitude`, `longitude`, `accuracyM`, optional `headingDeg`.
- Server also stores `receivedAt` (server clock). Use `receivedAt` for matching to frames, because desktop and phone clocks can differ.
- Do not invent points. If the browser gives none, send nothing and show Unavailable.

## 4.4 Fallback transport (build only if needed)

If LiveKit keys are not in `.env` by **hour 3**, or LiveKit cannot connect from the venue network during rehearsal, build the fallback:
- Phone draws its camera to a canvas at 4 fps, JPEG quality 0.6, 640 px wide, sends over a WebSocket `/api/relay/{sessionId}/publish` (authenticated by `phoneSecret`).
- Server relays the latest frame only (no queue) to desktop subscribers on `/api/relay/{sessionId}/view`.
- Desktop renders frames into an `<img>`/canvas, and the FrameSampler reads from that instead of `<video>` (same interface: `getCurrentFrame(): ImageBitmap | null`).
- Label `DEMO FALLBACK: LOW FRAME RATE RELAY` permanently while in use.

Also keep a **prerecorded clip** (`public/demo/clip.mp4`, founder-captured, real footage) that can be the video source, labelled `PRERECORDED DEMO CLIP`. The real AI still runs on its frames. Build this as an alternate source for the same FrameSampler (about 30 minutes of work, high value as insurance).

---

# 5. Data model (SQLite)

Create tables on startup if missing (no migration framework). Use TEXT UUIDs, ISO-8601 UTC timestamps, JSON stored as TEXT. Column names match v2 where possible so a later Postgres move is mechanical.

```sql
capture_sessions (
  id TEXT PK, room_name TEXT UNIQUE NOT NULL,
  pairing_token_hash TEXT, pairing_code_hash TEXT,
  pairing_expires_at TEXT, pairing_used_at TEXT, failed_pair_attempts INTEGER DEFAULT 0,
  phone_secret_hash TEXT, device_label TEXT,
  status TEXT NOT NULL,            -- created|paired|ended|failed (LIVE is a UI state from fresh frames, not a DB state)
  transport TEXT,                  -- livekit|relay|prerecorded
  created_at TEXT, started_at TEXT, ended_at TEXT,
  is_demo INTEGER DEFAULT 0
)

telemetry_points (
  id TEXT PK, capture_session_id TEXT NOT NULL,
  captured_at TEXT, received_at TEXT NOT NULL,
  latitude REAL NOT NULL, longitude REAL NOT NULL,
  accuracy_m REAL, heading_deg REAL
)

vision_inferences (
  id TEXT PK, capture_session_id TEXT,
  frame_timestamp TEXT NOT NULL,
  model_provider TEXT, model_name TEXT, model_version TEXT, compute_device TEXT,
  prompt_set_id TEXT, prompt_set_version TEXT,
  inference_ms INTEGER, status TEXT,  -- completed|empty|error|not_configured
  raw_response TEXT, created_at TEXT
)

detections (
  id TEXT PK, inference_id TEXT NOT NULL,
  label TEXT, class_key TEXT, score REAL,
  bbox TEXT,                        -- {"x","y","width","height"} normalised 0..1
  created_at TEXT
)

evidence_assets (
  id TEXT PK, storage_path TEXT NOT NULL, media_type TEXT,
  sha256 TEXT NOT NULL, width INTEGER, height INTEGER,
  captured_at TEXT, created_at TEXT
)

observations (
  id TEXT PK,
  source_type TEXT NOT NULL,        -- live_phone|prerecorded_clip|synthetic_demo
  capture_session_id TEXT, inference_id TEXT, detection_id TEXT,
  evidence_asset_id TEXT,
  observed_at TEXT NOT NULL,
  latitude REAL, longitude REAL, location_accuracy_m REAL,
  location_source TEXT NOT NULL,    -- gps|manual|none
  class_key TEXT, label TEXT,       -- current (may be corrected by review)
  original_class_key TEXT,          -- as the model said it; never changes
  operator_note TEXT,
  review_state TEXT NOT NULL,       -- needs_review|confirmed|corrected|dismissed|more_info_requested
  is_synthetic INTEGER DEFAULT 0,
  created_at TEXT
)

review_actions (
  id TEXT PK, observation_id TEXT NOT NULL,
  action TEXT NOT NULL,             -- confirm|correct|dismiss|request_more_info
  previous_state TEXT, new_state TEXT,
  previous_class_key TEXT, new_class_key TEXT,
  note TEXT, reviewer TEXT DEFAULT 'demo-reviewer', created_at TEXT
)
```

Retention: inferences and detections are cheap rows; keep them. **No frame image is stored unless an observation is captured.** Evidence JPEGs live in `server/data/evidence/{sha256}.jpg` and are served by `GET /api/evidence/{id}` (reviewer routes only, Section 6.1).

Deferred to after the hackathon (do not build): `devices`, `assets`, `assertions`, `domain_assessments`, PostGIS. Mention them in the pitch as the platform roadmap; the architecture slide can show them.

---

# 6. API

All bodies validated with Pydantic (server) and zod (client). Errors: `{ "error": { "code", "message", "requestId" } }`. Add a request-ID middleware and structured log lines.

| Method & path | Caller | Purpose |
|---|---|---|
| `GET /api/health` | desktop | `{ db, vision: {status, model, device}, livekit: configured\|missing, publicAppUrl }`. Drives the status pills. |
| `POST /api/capture-sessions` | reviewer | Create session (Section 4.1). |
| `GET /api/capture-sessions/{id}` | reviewer | Status, last telemetry, transport. |
| `POST /api/capture-sessions/pair` | phone | `{ token? , code?, deviceLabel }` → LiveKit publish token + `phoneSecret`. |
| `POST /api/capture-sessions/{id}/viewer-token` | reviewer | Subscribe-only LiveKit token. |
| `POST /api/capture-sessions/{id}/telemetry` | phone (`X-Phone-Secret`) | Store a telemetry point. 403 if session ended. |
| `POST /api/capture-sessions/{id}/end` | reviewer | End session, delete LiveKit room. |
| `POST /api/vision/infer-frame` | reviewer | multipart: `frame` (JPEG ≤ 800 px long side), `captureSessionId`, `frameTimestamp`, `domainPackId`. Returns v2 §7.4 schema plus `compute_device`. |
| `POST /api/observations` | reviewer | multipart: `frame` (the exact JPEG that was analysed), `inferenceId`, `detectionId?`, `captureSessionId`, `observedAt`, `note?`, optional `manualLocation {lat, lon}`. Server picks the telemetry point with the nearest `received_at` within ±30 s; else manual if given (`location_source=manual`); else `none`. Returns `{ id, reviewState: "needs_review" }`. |
| `GET /api/observations?sessionId=&status=&includeSynthetic=` | reviewer | List, newest first, limit/offset. |
| `GET /api/observations/{id}` | reviewer | Full detail incl. inference, detection, evidence URL, review history. |
| `POST /api/observations/{id}/review` | reviewer | `{ action, newClassKey?, note? }`. Appends to `review_actions`, updates `review_state` (and `class_key` for `correct`). `correct` requires `newClassKey`. |
| `GET /api/observations/{id}/domain-view?domain=` | reviewer | Computed view (Section 8). Read-only. |
| `GET /api/domain-packs` | any | Pack list with id, name, version. |
| `POST /api/ask` | reviewer | Rule-based Ask Mappa (Section 8.3). |
| `GET /api/evidence/{id}` | reviewer | Evidence JPEG. |
| `POST /api/demo/reset` | reviewer | Body must contain `{ "confirm": "RESET DEMO" }`. Ends sessions, deletes rows where `is_synthetic=1` or `is_demo=1`, re-seeds. Never deletes captured live observations unless `{ "includeLiveCaptures": true }` is also sent, which the UI offers as a second, separate confirmation. |

## 6.1 Reviewer-route protection (hackathon grade)

`cloudflared` adds a `Cf-Connecting-IP` header to every tunnelled request. Reviewer routes return 403 if that header is present. The desktop on `localhost` never has it; the phone always does. Phone routes (`pair`, `telemetry`, relay publish) are the only ones allowed through the tunnel. Write a test for this. Document in the README that this is not real authentication and must be replaced before any deployment.

## 6.2 Vision endpoint behaviour

- Model loads once at server start, in a background thread, so the server starts fast. `/api/health` reports `loading` → `ready` / `error`.
- Inference runs in a thread pool with a single lock (one at a time). If busy, return `429 busy` immediately; the client treats that as a skipped tick, not an error.
- Prompts come from the active domain pack (Section 8). GroundingDINO text format: lowercase phrases joined with `". "` and ending with `"."`. Keep each pack to **6 prompts or fewer**: more prompts lower quality for this model.
- Thresholds in config: `VISION_BOX_THRESHOLD=0.30`, `VISION_TEXT_THRESHOLD=0.25`. Tune them in hour 1 against real photos and record the chosen values in `DECISIONS.md`.
- Map each returned phrase to a `class_key` using the pack's prompt table. Unknown phrase → `class_key: "unmapped"`, still shown.
- The `transformers` post-processing function signature has changed across versions (`box_threshold` vs `threshold`). Check the installed version and pin it in `pyproject.toml`.
- If the adapter is `unavailable`, return `status: "not_configured"` and an empty list. The UI shows `AI VISION NOT CONFIGURED`.

---

# 7. Screens and brand

Use the existing tokens and components. App screens follow the brand's **UI cutout pattern**: mist ground, white cards (`Card`), one lime hero card, pill tabs (`PillTabs`), Urbanist interface type. The lime-and-grid poster style (`bg-ground`, `Band`, `Sticker`, Poppins headline) is for the landing page and the pitch moments only.

State styling without new colours:
- `LIVE`: navy pill, lime text, small solid dot.
- `CONNECTING` / `RECONNECTING`: white pill, navy text, dashed navy border.
- `OFFLINE` / `ERROR`: navy pill with paper text, plus an explicit word (`STREAM OFFLINE`, `AI VISION OFFLINE`, `INFERENCE ERROR`). The word carries the meaning, not a colour.
- `DEMO / SYNTHETIC`, `DEMO FALLBACK`, `PRERECORDED DEMO CLIP`, `MANUAL LOCATION`: a navy `Sticker`-style tag with crosshatch, always visible on the item.
- Detection boxes: 3 px lime stroke with a 1 px navy outer stroke (readable on any video), label chip navy with lime text: `pothole · 0.42`.
- Icons: 2 px navy line icons only (brand rule). No emoji.

## 7.1 Routes

| Route | Content |
|---|---|
| `/` | Poster-style landing: headline, one band ("Connect a device. Observe the world."), button into `/command`. |
| `/command` | Command centre (below). |
| `/capture/:token` | Phone capture page (Section 4.2). |
| `/pair` | Phone: type the 6-digit code. |
| `/observations/:id` | Observation detail and review. |
| `/demo` | Health checks, reset button with typed confirmation, link to the prerecorded clip source. |

## 7.2 Command centre layout (1440 px wide; must also work at 1280 for a projector)

- **Header (64 px):** "Mappa · Infrastructure Intelligence", domain `PillTabs` (Government | Insurance | Telecom | Emergency), status pills (Stream, AI, GPS), **Connect phone** button, `DEMO MODE` tag when seeded data is shown.
- **Left column (about 62%):**
  - Live video panel, navy background, 16:9, source label + resolution + `LIVE` pill + **Stop session**.
  - Directly below or beside it: **AI view** panel showing the last analysed frame with boxes, "Analysed 1.2 s ago · 640 ms · grounding-dino-tiny · mps", and an empty-result message when applicable. Clicking a box selects that detection.
  - **Capture observation** button (lime hero style) enabled when a detection (or the whole frame) is selected.
- **Right column (about 38%):**
  - Event timeline (newest first, cap 50 rows in memory): label, model score, frame time, location yes/no, model, and a Capture action. Collapse consecutive identical labels into one row with a count, so 1 fps does not flood the list.
  - Device card: device label, camera state, GPS state, lat/lon, accuracy, last telemetry time, session duration.
  - Ask Mappa card: 5 suggested-question chips plus a text box.
- **Bottom band (320 px):** MapLibre map: phone position (pulsing navy dot with accuracy circle), saved observations (lime pins; synthetic pins hatched and tagged), and the observation list beside it. Map failure → "Map unavailable" with the list still working.
- **Observation drawer** (opens after capture or click): evidence frame with box, metadata, review buttons, and the **Domain lens** panel for the selected domain.

The idle state before pairing must look intentional: a large QR card with "Scan with your phone camera" and the 6-digit code, not an empty black box.

## 7.3 Observation detail `/observations/:id`

Evidence image with bbox, source (session, device label, transport), observed time, coordinates + accuracy + `location_source`, model/provider/version/device, prompt set id/version, model score, original vs current class, operator note, review state, full review history, and the four domain lenses as tabs. Buttons: Confirm, Correct (opens class picker from the active pack), Dismiss, Request more info. Each action asks for an optional note.

---

# 8. Domain packs and Ask Mappa

## 8.1 Pack file format (`server/app/domain/packs/<id>.json`)

```json
{
  "id": "government",
  "name": "Government / Infrastructure",
  "version": "1.0.0",
  "prompts": [
    { "phrase": "pothole", "class_key": "road_surface_damage_candidate", "label": "possible pothole" },
    { "phrase": "cracked road", "class_key": "road_surface_damage_candidate", "label": "possible road crack" },
    { "phrase": "standing water", "class_key": "standing_water_candidate", "label": "possible standing water" },
    { "phrase": "drainage channel", "class_key": "drainage_candidate", "label": "drainage channel candidate" },
    { "phrase": "street light", "class_key": "streetlight_candidate", "label": "streetlight candidate" },
    { "phrase": "traffic sign", "class_key": "traffic_sign_candidate", "label": "traffic sign candidate" }
  ],
  "relevance": {
    "road_surface_damage_candidate": "Possible input to a road inspection queue.",
    "default": "May be useful as a public-asset inventory or inspection candidate."
  },
  "workflow_item": "Infrastructure inspection candidate",
  "workflow_actions": ["Add to inspection queue", "Request site visit"],
  "required_inputs": ["Engineering inspection", "Asset register match", "Repeat observation over time"],
  "can_conclude": ["A visual candidate was seen at this time and place"],
  "cannot_conclude": ["Severity or engineering condition", "Whether repair is needed or done"]
}
```

Write all four packs (government, insurance, telecom, emergency). Suggested prompt sets (each ≤ 6):
- **Insurance:** building, building entrance, fence, roof, standing water, damaged wall. `cannot_conclude` must include flood probability, premium, insured value, underwriting decision.
- **Telecom:** utility pole, telecommunications cabinet, antenna, overhead cable, street light, building. `cannot_conclude` must include signal strength, coverage, latency, dropped calls; `required_inputs` must include RF/network telemetry from the operator or a measurement device.
- **Emergency:** standing water, fallen tree, smoke, blocked road, debris, damaged road. `cannot_conclude` must include declaring an incident, dispatching responders, route safety.

The domain switch changes two things: (a) the **prompts** used for new inferences, and (b) the **lens** shown for existing observations. It never writes to an observation. Show the active prompt set in the AI view ("Looking for: pothole, cracked road, …") so judges can see why switching domains changes what gets detected.

## 8.2 Domain view (computed, read-only)

`GET /api/observations/{id}/domain-view?domain=telecom` returns `{ observationId, domain, packVersion, relevance, workflowItem, workflowActions, requiredInputs, canConclude, cannotConclude }`, built from the pack. The `observationId` must equal the requested id: write a test that fetches all four views and checks the observation row is byte-identical before and after.

## 8.3 Ask Mappa (rule-based)

Intents, matched by keywords, each with a suggested-question chip:

| Intent | Example question | Answer built from |
|---|---|---|
| `session_summary` | What has this phone observed in this session? | Counts by label/state for the current session, list of observation IDs. |
| `needs_review` | Which detections still need review? | Observations with `needs_review`. |
| `by_category` | Which observations relate to road infrastructure? | `class_key` groups (road, drainage, asset, water). |
| `insurer_needs` | What would an insurer need before assessing this property? | Insurance pack `required_inputs` + `cannot_conclude`, plus the selected observation's ID. |
| `signal_quality` | Can this camera determine mobile signal quality? | Telecom pack `cannot_conclude` + `required_inputs`. Answer is "No", with the reason. |

Response: `{ answer, observationIds, inferenceIds, limitations, intent }`. If no intent matches: list the questions it can answer. Never generate free text beyond templates. Label the card "Answers built only from this session's stored records."

---

# 9. Build order (time-boxed)

Hours are working hours, not clock hours. Leave 6+ hours for sleep and travel. **At the end of every block the app must run.**

| Block | Hours | Deliverable | Exit check |
|---|---|---|---|
| A. Setup + model spike | 0–1.5 | git init; uv project on Python 3.12; download `grounding-dino-tiny`; `scripts/benchmark_model.py` runs 10 images on `mps` and `cpu` and prints median ms. | Median ≤ 2.5 s on mps. If not: try OWL-ViT; if still not, drop the sample rate to every 2–3 s and say so in the UI. Record numbers in `DECISIONS.md`. |
| B. Backend skeleton | 1.5–3.5 | FastAPI, SQLite schema, seed (5 synthetic records D-001..D-005 from v2 §17 with a clearly synthetic location), health, domain packs, observations list/detail, review, vision endpoint wired to the adapter. pytest for pairing expiry/reuse, review history, domain-view immutability, tunnel guard. | `uv run pytest` green. curl an image to `/api/vision/infer-frame` and get real boxes. |
| C. Command centre shell | 3.5–5.5 | Router, command layout with brand, map with seeded pins, observation list, drawer, detail page, review buttons, domain tabs + lens panel, Ask Mappa. | Founder can do the whole review/domain/ask part of the demo on seed data. |
| D. Pairing + phone + LiveKit | 5.5–9 | `scripts/dev.sh` (FastAPI + Vite + cloudflared, parses the `trycloudflare.com` URL, sets `PUBLIC_APP_URL`), QR pairing, capture page, publish, desktop subscribe, telemetry, device card, phone dot on map, stop session. | Real phone video on the laptop through the tunnel URL. **If LiveKit keys are missing at hour 3, switch this block to the WebSocket relay (§4.4).** |
| E. Live AI loop | 9–11.5 | FrameSampler (1 fps, one in flight, 640 px JPEG), AI view panel with boxes, timeline, status pills, latency display, error/empty/not-configured states. | Pointing the phone at a printed road photo shows real boxes within ~2 s. |
| F. Capture from live | 11.5–13 | Capture observation from the analysed frame, nearest-GPS matching, manual-location picker on the map, evidence storage, map pin appears. | Captured observation survives a desktop refresh and opens in detail with all provenance. |
| G. Fallbacks + polish | 13–15 | Prerecorded clip source, demo reset page, idle/empty/error states, 1280 px layout check, README, `.env.example`, `THIRD_PARTY_NOTICES.md`, vitest for bbox scaling and sampler skip logic. | `npm run typecheck && npm run build && npm test && uv run pytest` all green. |
| H. Rehearsal | 15–16 | Run the full 4-minute script 3 times on the real phone and network (Section 10). | Three clean runs. Fix only what broke. |

If behind schedule, cut in this order: Ask Mappa free-text box (keep chips) → `/pair` manual code page (keep QR) → WebSocket relay (keep prerecorded clip) → observation detail page (keep the drawer) → domain lens on the detail page (keep it in the drawer). **Never cut:** honest states, synthetic labels, review history, the four domain lenses in the drawer.

---

# 10. Demo-day plan

## 10.1 Network
- Everything depends on internet (LiveKit Cloud, tunnel, tiles). Do not rely on venue Wi-Fi alone. Bring a personal hotspot (a second phone or MiFi) with data. Laptop and capture phone both join it.
- Start `scripts/dev.sh` at least 10 minutes before presenting. The tunnel URL is new each run, so generate the QR after starting.
- Pre-download the model weights at home (hundreds of MB). Do not download at the venue.

## 10.2 Indoor scene
- Before the event, photograph 6–10 real scenes in Ilorin (potholes, drains, poles, streetlights, standing water), safely and while stationary. Print 3–4 at A4/A3. Label each print on the back with where and when it was taken.
- On stage, point the live phone at a print and say so: "This is a photo I took on <street>; the AI is analysing the live camera feed of it." That is honest live inference.
- GPS indoors will be poor. Show the accuracy number as is. If needed, use the manual location picker; it is tagged `MANUAL LOCATION`.

## 10.3 Backups, in order
1. LiveKit fails → WebSocket relay (if built), labelled.
2. Phone fails → prerecorded clip as the source, labelled; AI still runs live on it.
3. Model fails → `AI VISION OFFLINE` shown honestly; continue with seeded observations for review + domains + Ask Mappa.

## 10.4 Script mapping (v2 §2.2)
| Time | Action | Screen |
|---|---|---|
| 0:00 | Problem statement | Landing page |
| 0:25 | Connect phone, scan QR | Command idle QR card → LIVE |
| 0:55 | Point at print | Live video + AI view boxes + timeline |
| 1:35 | Click a box → Capture | Drawer opens, pin on map |
| 2:05 | Confirm or Correct | Review history row appears |
| 2:45 | Switch Gov → Insurance → Telecom → Emergency | Lens panel changes; same observation ID shown; AI view prompt list changes |
| 3:35 | Ask "Can this camera determine mobile signal quality?" | Grounded "No" with cited IDs |

---

# 11. Environment

`.env.example` (placeholders only):

```env
# Public URL the phone uses. scripts/dev.sh fills this from the tunnel.
PUBLIC_APP_URL=

# LiveKit Cloud (founder creates the project; never expose the secret to the browser)
LIVEKIT_URL=
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=

# Vision
VISION_PROVIDER=grounding_dino      # grounding_dino | owlvit | none
VISION_MODEL_ID=IDEA-Research/grounding-dino-tiny
VISION_DEVICE=mps                   # mps | cpu
VISION_BOX_THRESHOLD=0.30
VISION_TEXT_THRESHOLD=0.25

# Frontend (Vite exposes only VITE_* to the browser)
VITE_FRAME_INTERVAL_MS=1000
VITE_FRAME_MAX_SIDE_PX=640
VITE_MAP_STYLE_URL=https://tiles.openfreemap.org/styles/liberty

# Storage
DATA_DIR=server/data
PAIRING_TTL_MINUTES=10
```

Vite config additions: proxy `/api` (including WebSocket for the relay) to `http://localhost:8000`; `server.allowedHosts: [".trycloudflare.com"]`.

Founder setup the README must spell out (these are steps for the founder, not the agent):
1. `brew install uv cloudflared`
2. Create a LiveKit Cloud project, copy URL/key/secret into `.env`.
3. `npm install`, `cd server && uv sync`, `uv run python scripts/benchmark_model.py`
4. `./scripts/dev.sh`, open `http://localhost:5173/command`, scan the QR.

---

# 12. Acceptance tests (must pass before the demo)

Automated:
- Pairing token works once; second use → 410; expired → 410; 6th wrong code → session failed.
- Telemetry without or with the wrong `X-Phone-Secret` → 403; after session end → 403.
- Reviewer routes with a `Cf-Connecting-IP` header → 403.
- Vision response validates against the schema; all bbox values within 0..1.
- `not_configured` adapter returns zero detections (no fake boxes).
- Review `correct` without `newClassKey` → 422; every review appends one history row; `original_class_key` never changes.
- Domain views for all four packs leave the observation row unchanged.
- Insurance/telecom/emergency views contain their required `cannot_conclude` items.
- Ask Mappa `signal_quality` answer contains "No" and cites the telecom limitation.
- Demo reset without the confirm phrase → 400; with it, live captures survive unless the second flag is sent.
- Frontend: bbox → canvas pixel mapping with letterboxing; sampler skips a tick while a request is in flight.

Manual (rehearsal):
- iPhone Safari and Android Chrome both pair and stream (test whichever phone will be used, at minimum).
- Camera denied shows instructions; GPS denied still streams.
- Kill the vision model mid-stream → video continues, `AI VISION OFFLINE` shown.
- Refresh the desktop → saved observations still there.
- Lock the phone screen → desktop shows reconnecting / offline, not LIVE.

---

# 13. Licences (`THIRD_PARTY_NOTICES.md`)

List each with code licence and, separately, weights/data licence, checked against the actual repo or model card at install time: React, Vite, Tailwind, MapLibre GL JS (BSD-3-Clause), OpenFreeMap + OpenStreetMap data (ODbL, attribution in the map UI), LiveKit client/server SDKs (Apache-2.0) and LiveKit Cloud terms (separate), FastAPI, PyTorch, Hugging Face Transformers, the Grounding DINO / OWL-ViT checkpoints (read their model cards), qrcode.react, zod. Do not use Ultralytics YOLO (AGPL-3.0). Fonts: Poppins and Urbanist (OFL).

---

# 14. Explicitly not in this build

Native apps; PostGIS/Supabase; assets/assertions/domain_assessments tables; SAM 2; object tracking; multi-phone sessions; route playback; exports; LLM-powered Ask Mappa; real auth; cloud deployment; continuous recording; any person/face/plate identification; any risk score, RF metric, or incident declaration. These belong in the pitch's roadmap slide, not the build.
