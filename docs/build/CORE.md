# MAPPA build: CORE (read this in every session)

Version 3.1, local-first. 18 December 2026. Target: Apple M2 MacBook, 16 GB, macOS.
Repo: `/Users/ayob/Documents/Kwara AI`. Work only in the worktree `worktrees/mappa-build` (branch `mappa-build`).

**Goal:** Phone camera → live video on laptop → real AI boxes on sampled frames → save one as an evidence-backed observation on a map → human review → same observation seen through 4 domain lenses (Government, Insurance, Telecom, Emergency).

**Local-first:** at demo time the laptop and capture phone join the founder's own Wi-Fi router, with its internet (WAN) cable unplugged (founder decision, 19 Dec 2026). Everything runs on the laptop: web app, API, AI model, map tiles, video. No internet at demo time. Internet is needed only for downloads (Block 0) and submission (Block I).

**Submission:** the hackathon needs a link that opens without signing in. The live system cannot be hosted, so submit (1) a recording link of a real run (required) and (2) a static read-only showcase link replaying one real exported session (recommended).

---

## 1. Session protocol (follow exactly)

1. Read, in this order: `docs/build/CORE.md` (this file), `docs/build/PROGRESS.md`, then **only** the block file for the current block (`docs/build/blocks/<X>.md`). Do not read other block files or `docs/reference/` unless the current block file tells you to.
2. Do only the current block. If you find work that belongs to another block, write it under "Notes for later blocks" in `PROGRESS.md` and move on.
3. At the end of the block: run that block's exit checks, update `PROGRESS.md` (status, decisions, problems, files created, exact next step), add decisions to `DECISIONS.md`, commit, and **stop**. Report what passed and what did not.
4. If a block runs out of context or time, commit what works, write precisely where you stopped in `PROGRESS.md`, and stop. The next session continues from there.
5. Read existing code through the files a block names. Prefer reading the schema/interface files (`server/app/schemas.py`, `src/lib/schemas.ts`, `src/lib/dataSource.ts`, `src/features/stream/videoSource.ts`) over re-reading the whole codebase.

### Test-driven development (required)
Every block except 0 (downloads) and A (throwaway spikes) is built test-first. Each block file has a **Tests first** section listing the tests to write.

1. **Red:** write the next test (or a small group) from the block's Tests first list before any implementation code. Run it and confirm it fails for the right reason: the behaviour is missing, not a typo or import error in the test.
2. **Green:** write the minimum code that makes it pass.
3. **Refactor:** clean up with all tests green. Then the next test. Work in small red → green → refactor loops; never write a whole feature and add tests afterwards.
4. New behaviour that is not on the list gets a test first too. Add it to the block file's list.
5. A bug found later (including in rehearsal) gets a failing test that reproduces it before the fix, whenever it can be reproduced without real hardware.
6. Never commit with failing tests. Never delete, skip or weaken a test to make it pass. If a test is wrong, say why in `PROGRESS.md` and change it deliberately.
7. Log one line per block in `PROGRESS.md`: tests written, first red run seen, final count passing.

**What is tested automatically:** pure functions, services, API routes (FastAPI `TestClient`), WebSocket handlers, data sources, hooks and component behaviour (visible text, states, labels, enabled/disabled). **What stays manual** (listed as manual checks in each block): pixel layout, the real camera, real WebRTC between two devices, real GPS, real model accuracy.

**Test design:**
- Test through public interfaces: HTTP routes, exported functions, rendered components. Not private helpers or internal state.
- Make tests fast and deterministic by injection: `create_app(settings, clock=..., vision_adapter=...)`, a temporary SQLite file per test, fake timers in vitest, a fake `RTCPeerConnection` and fake `fetch` where needed.
- No real model in unit tests. A `FakeVisionAdapter` (in `server/tests/fakes.py`, never imported by app code) returns fixed boxes. One opt-in test marked `@pytest.mark.model` runs the real model on one image; it is excluded by default (`-m "not model"`).
- Shared fixtures in `shared/` (`ask_cases.json`, `domain_view_cases.json`) are run by both pytest and vitest so the Python and TypeScript versions cannot drift.
- Tools: `pytest`, `httpx`, FastAPI `TestClient`; `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`.

### Output hygiene (protects the context window)
- Long commands write to a log and show only the tail or failures:
  `npm install > /tmp/mappa-npm.log 2>&1; tail -5 /tmp/mappa-npm.log`
  `uv run pytest -q 2>&1 | tail -20`
  `npm run build > /tmp/mappa-build.log 2>&1 || tail -40 /tmp/mappa-build.log`
- Do not print whole files you just wrote. Do not `cat` lock files, model files, `.pmtiles`, images or `node_modules`.
- Use `grep -n` / line ranges to read parts of large files.

### Working rules
- Do not ask the founder routine questions. Decide, record in `DECISIONS.md`, continue.
- Frontend package manager: npm (existing `package-lock.json`). Python: `uv`, Python 3.12 pinned.
- Reuse the brand components in `src/components/ui` and `src/components/brand`. No second component library.
- Never create accounts, accept terms, enter credentials or upload anything for the founder. Write the exact steps instead.
- Code quality: clear names, small focused functions, business logic out of React components and route handlers, config values in one place (`server/app/config.py`, `src/config.ts`), no magic numbers.
- Commit messages: plain, no AI attribution lines.
- Every commit leaves the app runnable and all tests green.

---

## 2. Honesty rules (never cut)

1. Never draw a box the model did not return. No canned or animated detections in live mode.
2. Show model name, device (mps/cpu), inference ms and score on every AI result. Call it "model score", not probability or confidence.
3. AI output is a candidate. Every saved observation starts as `needs_review`.
4. Empty result → "No supported detections on this analysed frame". Never "scene is safe".
5. `LIVE` only when frames are actually arriving (video frame callback within the last 2 s).
6. Seed data is marked `DEMO / SYNTHETIC` everywhere (list, map marker, detail). Seed coordinates are labelled synthetic.
7. Manual location is labelled `MANUAL LOCATION`. Never fabricate GPS.
8. Fallback video is labelled `PRERECORDED DEMO CLIP` for as long as it is on screen. (The frame-relay fallback and its `DEMO FALLBACK: FRAME RELAY` label were never built; decision of 19 Dec 2026.)
9. No audio. No raw video storage: only frames the operator saves.
   **People and vehicles (founder decision, 18 Dec 2026):** the model may detect that a person or a vehicle (car, truck, bus, motorcycle, tricycle) is *present* and show it as a detection labelled only by type (`person`, `truck`). Never identify who someone is, never recognise faces, never read or store number plates, never track an individual across frames, never estimate age, gender or ethnicity. Saved evidence frames have every `person` box blurred before they are written to disk; the live AI view (local screen only) is not blurred. Vehicle detections never claim speed, traffic volume, ownership or fault.
10. Insurance view never shows a risk score or premium. Telecom view never claims signal/RF quality. Emergency view never declares an incident or dispatches. No claims of official integrations.
11. The hosted showcase shows a permanent `RECORDED SESSION · <date> · NOT LIVE` banner, contains only real exported model outputs plus labelled synthetic seed, and never shows `LIVE`.

---

## 3. Architecture

```
 Router Wi-Fi (WAN cable unplugged, no internet needed)
 Capture phone: https://<laptop-LAN-IP>:5173/capture/:token
   getUserMedia (rear, no audio) · watchPosition · RTCPeerConnection (sendonly)
        │ WebRTC media, peer-to-peer        │ HTTPS + WSS: pair, telemetry, signalling
        ▼                                   ▼
 Laptop
   Vite HTTPS :5173 (mkcert cert, host 0.0.0.0), serves app + /maps/ilorin.pmtiles,
     proxies /api (http + ws, xfwd) → 127.0.0.1:8000
   Browser https://localhost:5173/command
     RTCPeerConnection (recvonly) → <video> → FrameSampler (1 fps, one in flight) → POST /api/vision/infer-frame
   FastAPI 127.0.0.1:8000 (uv, Python 3.12)
     sessions · pairing · telemetry · signalling WS · vision · observations · review · packs · ask · demo
     VisionAdapter → grounding-dino-tiny on MPS (HF cache, HF_HUB_OFFLINE=1)
     SQLite server/data/mappa.db · JPEGs server/data/evidence/
```

- FastAPI binds to `127.0.0.1`; the phone reaches it only through the Vite proxy.
- Video never passes through FastAPI.
- Frame sampling uses backpressure with catch-up: one request in flight; the next frame is sent as soon as the previous result returns, but never sooner than 1000 ms after the previous send. Stale frames are never queued.

## 4. Tech choices

| Layer | Choice |
|---|---|
| Frontend | Existing Vite 8 + React 19 + TS + Tailwind v4. Add `react-router-dom`, `maplibre-gl`, `pmtiles`, `@protomaps/basemaps`, `qrcode.react`, `zod`, `vitest`. |
| HTTPS on LAN | `mkcert` cert for `localhost`, `127.0.0.1` and the current LAN IP, loaded by Vite `server.https`. Fallback `@vitejs/plugin-basic-ssl`. |
| Video | Browser `RTCPeerConnection`, no media server, signalling over a FastAPI WebSocket, `iceServers: []` on the LAN. Fallback: the labelled prerecorded clip. |
| Map | MapLibre + `pmtiles` protocol + local `public/maps/ilorin.pmtiles`, style from `@protomaps/basemaps`, local glyphs/sprites. Online option: OpenFreeMap `https://tiles.openfreemap.org/styles/liberty`. Never `tile.openstreetmap.org`. OSM attribution always visible. |
| Backend | FastAPI + Uvicorn, Pydantic v2, stdlib `sqlite3`. |
| Vision | `torch` (MPS), `transformers`, `Pillow`. Model `IDEA-Research/grounding-dino-tiny`; fallback `google/owlvit-base-patch32`. Not Ultralytics (AGPL). |
| Tests (TDD) | `pytest` + FastAPI TestClient; `vitest` + `jsdom` + Testing Library. Tests are written before the code (§1). |

## 5. Repository layout (target)

```
docs/build/               CORE.md, PROGRESS.md, blocks/*.md
docs/reference/           full v3.1 spec (background only; do not load by default)
shared/                   ask_cases.json, domain_view_cases.json: fixtures run by pytest AND vitest
certs/                    gitignored
server/
  pyproject.toml
  app/
    main.py config.py db.py security.py schemas.py seed.py
    routes/   sessions.py telemetry.py signalling.py vision.py
              observations.py domain_packs.py ask.py demo.py evidence.py
    vision/   adapter.py grounding_dino.py owlvit.py unavailable.py
    domain/   packs/{government,insurance,telecom,emergency}.json  views.py
    ask/      intents.py
  scripts/  download_model.py benchmark_model.py export_showcase.py
  tests/    conftest.py (temp DB, fake clock) fakes.py (FakeVisionAdapter) test_*.py
  data/     gitignored: mappa.db, evidence/
scripts/    dev.sh make_cert.sh
public/     maps/ demo/ showcase/
src/
  config.ts
  lib/      api.ts schemas.ts dataSource.ts (interface) dataSource.api.ts dataSource.showcase.ts
  features/ pairing/ stream/ vision/ observations/ map/ domains/ ask/
  pages/    Landing Command Capture Pair ObservationDetail Demo
DECISIONS.md  THIRD_PARTY_NOTICES.md  .env.example  README.md
```

---

## 6. Data model (SQLite, created on startup)

TEXT UUIDs, ISO-8601 UTC timestamps, JSON as TEXT.

```sql
capture_sessions (id TEXT PK, pairing_token_hash TEXT, pairing_code_hash TEXT,
  pairing_expires_at TEXT, pairing_used_at TEXT, failed_pair_attempts INTEGER DEFAULT 0,
  phone_secret_hash TEXT, device_label TEXT,
  status TEXT NOT NULL,      -- created|paired|ended|failed  (LIVE is a UI state only)
  transport TEXT,            -- webrtc_local|relay|prerecorded
  created_at TEXT, started_at TEXT, ended_at TEXT, is_demo INTEGER DEFAULT 0)

telemetry_points (id TEXT PK, capture_session_id TEXT NOT NULL, captured_at TEXT,
  received_at TEXT NOT NULL, latitude REAL NOT NULL, longitude REAL NOT NULL,
  accuracy_m REAL, heading_deg REAL)

vision_inferences (id TEXT PK, capture_session_id TEXT, frame_timestamp TEXT NOT NULL,
  model_provider TEXT, model_name TEXT, model_version TEXT, compute_device TEXT,
  prompt_set_id TEXT, prompt_set_version TEXT, inference_ms INTEGER,
  status TEXT,               -- completed|empty|error|not_configured
  raw_response TEXT, created_at TEXT)

detections (id TEXT PK, inference_id TEXT NOT NULL, label TEXT, class_key TEXT,
  score REAL, bbox TEXT,     -- {"x","y","width","height"} normalised 0..1
  created_at TEXT)

evidence_assets (id TEXT PK, storage_path TEXT NOT NULL, media_type TEXT,
  sha256 TEXT NOT NULL, width INTEGER, height INTEGER, captured_at TEXT, created_at TEXT)

observations (id TEXT PK,
  source_type TEXT NOT NULL, -- live_phone|prerecorded_clip|synthetic_demo
  capture_session_id TEXT, inference_id TEXT, detection_id TEXT, evidence_asset_id TEXT,
  observed_at TEXT NOT NULL, latitude REAL, longitude REAL, location_accuracy_m REAL,
  location_source TEXT NOT NULL, -- gps|manual|none
  class_key TEXT, label TEXT, original_class_key TEXT, operator_note TEXT,
  review_state TEXT NOT NULL,    -- needs_review|confirmed|corrected|dismissed|more_info_requested
  is_synthetic INTEGER DEFAULT 0, created_at TEXT)

review_actions (id TEXT PK, observation_id TEXT NOT NULL,
  action TEXT NOT NULL,      -- confirm|correct|dismiss|request_more_info
  previous_state TEXT, new_state TEXT, previous_class_key TEXT, new_class_key TEXT,
  note TEXT, reviewer TEXT DEFAULT 'demo-reviewer', created_at TEXT)
```

No frame image is stored unless an observation is captured. `original_class_key` never changes.

## 7. API (JSON is camelCase; Pydantic `alias_generator=to_camel`, `populate_by_name=True`)

Errors: `{ "error": { "code", "message", "requestId" } }`. Request-ID middleware.

| Method & path | Caller | Purpose |
|---|---|---|
| `GET /api/health` | desktop | `{ db, vision:{status,model,device}, publicAppUrl, lanIp, certCoversLanIp, mapMode }` |
| `POST /api/capture-sessions` | reviewer | Create session → `{ sessionId, pairingUrl, pairingCode, expiresAt }` |
| `GET /api/capture-sessions/{id}` | reviewer | Status, last telemetry, transport |
| `POST /api/capture-sessions/pair` | phone | `{ token?, code?, deviceLabel }` → `{ sessionId, phoneSecret }` |
| `WS /api/signal/{id}?role=phone\|viewer` | phone (auth msg) / reviewer | WebRTC signalling |
| `POST /api/capture-sessions/{id}/telemetry` | phone, header `X-Phone-Secret` | Store telemetry; 403 if ended |
| `POST /api/capture-sessions/{id}/end` | reviewer | End, send `bye`, close sockets |
| `POST /api/vision/infer-frame` | reviewer | multipart `frame`, `captureSessionId`, `frameTimestamp`, `domainPackId` → InferenceResult |
| `POST /api/observations` | reviewer | multipart `frame`, `inferenceId`, `detectionId?`, `captureSessionId`, `observedAt`, `note?`, `manualLat?`, `manualLon?` → `{ id, reviewState }` |
| `GET /api/observations?sessionId=&status=&includeSynthetic=&limit=&offset=` | reviewer | List, newest first |
| `GET /api/observations/{id}` | reviewer | Detail incl. inference, detection, evidenceUrl, reviewHistory |
| `POST /api/observations/{id}/review` | reviewer | `{ action, newClassKey?, note? }` |
| `GET /api/observations/{id}/domain-view?domain=` | reviewer | Computed lens, read-only |
| `GET /api/domain-packs` · `GET /api/domain-packs/{id}` | any | Pack list / full pack |
| `GET /api/ask/intents` | any | `[{ intent, example }]` for the five questions Ask understands (never `unknown`) |
| `GET /api/vision/rules` | any | `{ modelId, boxThreshold, textThreshold, roadUsers:[prompt] }`: what the model is asked to find, for the Domain Packs page |
| `POST /api/ask` | reviewer | `{ sessionId?, domainPackId, question, selectedObservationId? }` → `{ answer, intent, observationIds, inferenceIds, limitations }` |
| `GET /api/evidence/{id}` | reviewer | Evidence JPEG |
| `POST /api/demo/reset` | reviewer | `{ confirm: "RESET DEMO", includeLiveCaptures?: bool }` |

InferenceResult: `{ inferenceId, captureSessionId, frameTimestamp, model:{provider,name,version}, computeDevice, promptSetId, promptSetVersion, inferenceMs, status, detections:[{ detectionId, label, classKey, score, bbox:{x,y,width,height}, description?, limitations[] }], frameSummary? }`.

**Reviewer guard:** reviewer routes allow only an original client of `127.0.0.1`/`::1`. Read the **right-most** `X-Forwarded-For` value (appended by the Vite proxy); if absent, the socket peer. Phone routes (pair, telemetry, phone side of signal) are the only LAN-reachable routes and require the pairing token or `phoneSecret`. This is hackathon-grade, not real auth; say so in the README.

---

## 8. Brand and states

App screens use the brand "UI cutout" pattern: mist ground, white `Card`s, one lime hero card, `PillTabs`, Urbanist type. Poster style (`bg-ground`, `Band`, `Sticker`, Poppins) only on the landing page. **No new colours** (brand rule), so states are carried by words, fills and patterns:

- `LIVE`: navy pill, lime text, solid dot.
- `CONNECTING` / `RECONNECTING`: white pill, navy text, dashed navy border.
- `STREAM OFFLINE` / `AI VISION OFFLINE` / `INFERENCE ERROR` / `AI VISION NOT CONFIGURED`: navy pill, paper text.
- `DEMO / SYNTHETIC`, `PRERECORDED DEMO CLIP`, `MANUAL LOCATION`, `RECORDED SESSION · NOT LIVE`: navy sticker-style tag with crosshatch.
- Save success/failure banners and the End session button may use the founder design's `success`/`error` (and `-soft`) colours (founder decision, 18 Dec 2026, Block U). Nothing else uses them.
- Detection boxes: 3 px lime stroke + 1 px navy outer stroke; label chip navy with lime text (`pothole · 0.42`).
- Map: mist/line/slate basemap tones, lime observation pins only. Icons: 2 px navy line icons. No emoji.

## 9. Environment (`.env.example`)

```env
PUBLIC_APP_URL=                       # set by scripts/dev.sh from the LAN IP
VISION_PROVIDER=grounding_dino        # grounding_dino | owlvit | none
VISION_MODEL_ID=IDEA-Research/grounding-dino-tiny
VISION_DEVICE=mps                     # mps | cpu
VISION_BOX_THRESHOLD=0.30
VISION_TEXT_THRESHOLD=0.25
HF_HUB_OFFLINE=1
VITE_APP_MODE=live                    # live | showcase
VITE_FRAME_INTERVAL_MS=1000
VITE_FRAME_MAX_SIDE_PX=640
VITE_MAP_MODE=offline                 # offline | online
VITE_MAP_PMTILES_URL=/maps/ilorin.pmtiles
VITE_MAP_ONLINE_STYLE_URL=https://tiles.openfreemap.org/styles/liberty
VITE_STUN_URLS=
VITE_RECORDING_URL=                   # showcase only: public recording link
DATA_DIR=server/data
PAIRING_TTL_MINUTES=10
CERT_DIR=certs
```

## 10. Blocks (one session each; see PROGRESS.md for status)

| Block | File | Needs internet | Hours |
|---|---|---|---|
| 0 | `blocks/0-downloads.md` | yes | before start |
| A | `blocks/A-spikes.md` | no | 0–2 |
| B | `blocks/B-backend.md` | no | 2–4 |
| C | `blocks/C-command-ui.md` | no | 4–6 |
| D | `blocks/D-pairing-video.md` | no | 6–9.5 |
| E | `blocks/E-live-ai.md` | no | 9.5–12 |
| E2 | `blocks/E2-fixes-road-users.md` | no | 12–13 |
| F | `blocks/F-capture.md` | no | 13–14.5 |
| G | `blocks/G-fallbacks-polish.md` | no | 13.5–15 |
| U | `blocks/U-ui-live-capture.md` | no | founder-added UI pass from `docs/design/live-capture.html` |
| H | `blocks/H-rehearsal-recording.md` | no | 15–16.5 |
| I | `blocks/I-showcase-submit.md` | yes | 16.5–18 |

Cut order if behind: Ask free-text box (keep chips) → `/pair` code page (keep QR) → (frame relay was dropped on 19 Dec 2026; the clip is the only video fallback) → observation detail page (keep the drawer) → lenses on the detail page → hosted showcase. **Never cut:** honest states, synthetic labels, review history, the four lenses in the drawer, the recording. If live video does not work by hour 13, jump to Block H and record using the prerecorded clip (labelled), then come back.

## 11. Not in this build

Native apps; LiveKit or any media server; tunnels; PostGIS/Supabase; devices/assets/assertions/domain_assessments tables; SAM 2; tracking; multi-phone; route playback; GeoJSON exports; LLM Ask Mappa; real auth; hosting the live backend or model; continuous recording; face recognition, identifying people, plate reading, tracking individuals; risk scores, RF metrics, incident declarations.
