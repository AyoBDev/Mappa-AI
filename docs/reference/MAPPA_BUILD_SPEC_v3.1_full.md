---
title: "MAPPA: 24-Hour Hackathon Build Spec"
version: "3.1, local-first (supersedes v2 for the build; v2 remains the product vision)"
date: "18 December 2026"
target_machine: "Apple M2 MacBook, 16 GB RAM, macOS"
repo: "/Users/ayob/Documents/Kwara AI (existing Vite + React 19 + Tailwind v4 brand design system)"
mode: "Local-first: the demo runs on a phone hotspot with no internet required"
---

> **Archived reference.** The build now runs from `docs/build/CORE.md`, `docs/build/PROGRESS.md` and `docs/build/blocks/*.md`. Agents should not load this file unless a block file points here. If the two disagree, `docs/build/` wins.

# 0. Read this first

You are the implementation agent. The hackathon starts in about 24 hours. There is one solo founder, one laptop (Apple M2, 16 GB), one **capture phone** and one **hotspot phone** (or MiFi). This document replaces v2 as the build instruction. v2 (`Mappa_Infrastructure_Platform_Live_Vision_Agent_Spec_v2.md`) is still the product vision and the honesty rules. Where they conflict, **this document wins**.

The one thing that must work:

**Phone camera → live video on laptop → real AI boxes on sampled frames → save one as an evidence-backed observation on a map → human review → same observation seen through 4 domain lenses.**

**Local-first means:** at demo time, the laptop and the capture phone join the same hotspot, and **everything runs on the laptop**: the web app, the API, the AI model, the map tiles and the video connection. Internet is not required at demo time. It is only needed once, before the event, to download packages, the model and the map (Section 0.2).

**Submission requirement (from the hackathon):** "Give a demo link, or a recording link if your project cannot be hosted. The demo must open without signing in." The live system cannot be hosted (it needs the laptop's model, a phone and a hotspot), so the submission is:
1. **Recording link (required):** a screen recording of a real live run, publicly viewable without sign-in.
2. **Showcase link (strongly recommended):** a static, read-only build of the app that replays one real recorded session, hosted publicly, no sign-in, clearly labelled as recorded.
Section 15 has the details. Both depend on Blocks A–F working first.

Everything else is secondary. If you are running out of time, cut from the bottom of the priority list in Section 9, never from the honesty rules in Section 2.

## 0.1 Working rules

1. Do not ask the founder routine implementation questions. Decide, record it in `DECISIONS.md`, and continue.
2. Git is already set up. `main` holds the baseline design system. Work in the worktree `worktrees/mappa-build` on branch `mappa-build`. Commit after each block in Section 9.
3. Keep the existing package manager for the frontend (npm, there is a `package-lock.json`). Use `uv` for Python.
4. Reuse the existing brand components in `src/components/ui` and `src/components/brand`. Do not install a second component library.
5. Do not create accounts, accept terms or enter credentials on the founder's behalf. Nothing in the local-first path needs an account.
6. Every hour or so, the app must still start and the last working feature must still work.
7. Before reporting done: `npm run typecheck`, `npm run build`, `npm test` (vitest), `uv run pytest`. Fix failures.
8. Final report: what works, what is simulated, what was verified on a real phone and what was not, how to pair a phone, how to run the demo, known limitations. Be exact. Do not round "mostly works" up to "works".

## 0.2 Internet-once checklist (do this first, while online)

The laptop was offline when this spec was written (`brew` could not resolve `formulae.brew.sh`). Nothing can be built until these downloads are done. Do them all in one online session, then verify offline (Wi-Fi off) that the app still starts.

| # | Download | Command / source | Size (approx.) |
|---|---|---|---|
| 1 | uv, mkcert | `brew install uv mkcert` (add `certs/` to `.gitignore`) | small |
| 2 | Python 3.12 | `uv python install 3.12` | ~50 MB |
| 3 | Python deps | `cd server && uv sync` (torch, transformers, fastapi, pillow, etc.) | ~1 GB |
| 4 | Frontend deps | `npm install` | ~200 MB |
| 5 | Vision model | `uv run python scripts/download_model.py` caches `IDEA-Research/grounding-dino-tiny` and `google/owlvit-base-patch32` in the Hugging Face cache | ~1–2 GB |
| 6 | Offline Ilorin map | `pmtiles` CLI from github.com/protomaps/go-pmtiles releases, then `pmtiles extract https://build.protomaps.com/<YYYYMMDD>.pmtiles public/maps/ilorin.pmtiles --bbox=4.45,8.38,4.70,8.60 --maxzoom=15` (pick a current build date from maps.protomaps.com/builds) | ~10–40 MB |
| 7 | Map fonts and sprites | Copy the needed glyph PBFs (e.g. Noto Sans Regular/Medium) and sprites from github.com/protomaps/basemaps-assets into `public/maps/` | ~5 MB |
| 8 | Founder's own media | Real Ilorin photos (6–10) and one short real clip in `public/demo/` | varies |

Then set `HF_HUB_OFFLINE=1` in `.env` so the model never tries to reach the internet at demo time.

Internet is needed a second time only for submission (Block I): uploading the recording and deploying the static showcase.

**Offline check (exit of Block A):** with Wi-Fi off, `./scripts/dev.sh` starts, `/api/health` reports the model `ready`, and the map renders Ilorin from the local file.

---

# 1. What changed from v2 and why (review summary)

| # | v2 said | v3.1 says | Why |
|---|---|---|---|
| 1 | Next.js + TypeScript | **Keep the existing Vite + React + TS + Tailwind v4 app** | The brand design system already exists here. A Next.js migration costs hours and gains nothing for a demo. v2 itself says "reuse the existing stack". |
| 2 | Next.js API routes + separate Python vision worker | **One Python FastAPI server** for API, vision, storage and video signalling | One backend process, one language, fewer moving parts for a solo founder. The vision code stays behind an adapter so it can be split out later. |
| 3 | PostgreSQL + PostGIS + Supabase (Auth, Storage, Realtime) | **SQLite file + JPEGs on local disk**, plain lat/lon columns | No accounts, no internet, no migrations server. Schema is written so it can move to Postgres/PostGIS later. Nothing in the 4-minute demo needs spatial SQL. |
| 4 | 10 tables incl. `devices`, `assets`, `assertions`, `domain_assessments` | **7 tables** (Section 5). Assets/assertions deferred. Domain views computed at read time from pack JSON | Assets and assertions never appear on screen in the demo script. Computing domain views at read time also guarantees the observation is never mutated by a domain switch. |
| 5 | GroundingDINO, `VISION_DEVICE=cpu`, < 2.5 s target | **`IDEA-Research/grounding-dino-tiny` via Hugging Face `transformers` on Apple MPS**, benchmarked in hour 1, with **OWL-ViT** as the documented fallback | GroundingDINO-base on CPU is too slow for the 2.5 s target. Tiny on the M2 GPU (MPS) is the realistic laptop option. The official GroundingDINO repo needs CUDA ops; the `transformers` port does not. |
| 6 | Boxes drawn over the live video, with alignment logic | **Boxes drawn on an "AI view" panel showing the exact frame that was analysed** | Removes the whole timestamp-alignment problem. Boxes can never sit on the wrong imagery. This is the honest version and it is simpler. |
| 7 | LiveKit Cloud WebRTC | **Direct phone-to-laptop WebRTC over the hotspot**, signalled through FastAPI. LiveKit is not built in this version | No account, no internet, no third-party server. On one local network the two browsers can connect directly. |
| 8 | Phone reaches the laptop "over HTTPS" (unspecified) | **The laptop serves HTTPS itself on the hotspot network**, using an `mkcert` certificate for its LAN IP | Phones need a secure page for camera and GPS. A tunnel would need internet. |
| 9 | Telemetry endpoint had no auth | **Phone gets a per-session secret at pairing**; telemetry and signalling require it | Otherwise anyone on the network can post fake GPS or inject video. |
| 10 | "One protected demo reviewer account" | **Reviewer routes only accept requests from the laptop itself (loopback)** | Hackathon-grade, zero-setup protection: the desktop uses `localhost`, the phone uses the LAN IP. Documented as not production auth. |
| 11 | Online map tiles | **Offline PMTiles extract of Ilorin** served from the laptop; online style optional | The map works with no internet and needs no tile provider terms at demo time. |
| 12 | "Ask Mappa" (LLM implied) | **Rule-based Ask Mappa**: fixed intents, answers built from DB rows, always cites IDs | Grounded by construction, works offline, no API key, cannot hallucinate. An LLM layer is a post-hackathon option. |
| 13 | Assumed an outdoor road scene | **Plan for an indoor venue**: low-accuracy GPS, a manual location fallback, and printed photos of real Ilorin scenes as the target | Hackathon halls are indoors. GPS will be poor and there is no road. Pointing a live phone at a labelled printed photo is honest live inference. |
| 14 | ONNX Runtime note: "no WebGPU on Safari/iOS" | **Removed** | In-browser inference is not in this build, and that compatibility claim is likely out of date. |
| 15 | Lint required | **Typecheck + build + tests**; do not add ESLint now | The repo has no linter. Adding one is time spent on something judges never see. |
| 16 | Status colours not specified | **No new colours**. States use text + fill + pattern from existing tokens (Section 7) | The brand rules forbid colours outside the tokens, including red/amber. |

---

# 2. Honesty rules (non-negotiable, carried over from v2)

1. Never draw a box the model did not return. No canned or animated detections in live mode.
2. Show model name, device (mps/cpu), inference ms and score on every AI result. Call it "model score", not "probability" or "confidence".
3. AI output is a **candidate**. Every saved observation starts as `needs_review`.
4. Empty result: show "No supported detections on this analysed frame". Never present it as "scene is safe".
5. Never show `LIVE` unless frames are actually arriving (checked by the video element's frame callback within the last 2 s).
6. Seed data is visibly marked `DEMO / SYNTHETIC` everywhere it appears (list, map marker, detail page). Seed coordinates are labelled synthetic.
7. Manual location is labelled `MANUAL LOCATION`. Never fabricate GPS.
8. Fallback video (frame relay or prerecorded clip) is labelled `DEMO FALLBACK` / `PRERECORDED DEMO CLIP` for the whole time it is on screen.
9. No audio. No face, plate or person identification. No raw video storage: only frames the operator chooses to save.
10. Insurance view never shows a risk score or premium. Telecom view never claims signal/RF quality. Emergency view never declares an incident or dispatches. No claims of any official integration.
11. The hosted showcase shows a permanent `RECORDED SESSION · <date> · NOT LIVE` banner. It contains only real model outputs exported from a real run (plus the labelled synthetic seed). It never runs fake inference and never shows a `LIVE` pill.

---

# 3. Architecture

```
            Hotspot Wi-Fi (no internet needed), e.g. 172.20.10.0/28
 ┌──────────── Capture phone (Safari / Chrome) ────────────┐
 │ https://<laptop-LAN-IP>:5173/capture/:token              │
 │  getUserMedia (rear, no audio) · watchPosition           │
 │  RTCPeerConnection (sendonly video)                      │
 └───────┬───────────────────────────────┬─────────────────┘
         │ WebRTC media, peer-to-peer    │ HTTPS + WSS: pair, telemetry,
         │ over the hotspot LAN          │ signalling (offer/answer/ICE)
         ▼                               ▼
 ┌─────────────────────────── Laptop ───────────────────────────────┐
 │  Vite HTTPS server :5173 (mkcert cert, host 0.0.0.0)              │
 │   serves the app + /maps/ilorin.pmtiles; proxies /api → :8000     │
 │                                                                    │
 │  Browser: https://localhost:5173/command                           │
 │   RTCPeerConnection (recvonly) → <video>                           │
 │   FrameSampler (1 fps, one in flight) ──POST /api/vision──┐        │
 │                                                          ▼        │
 │  FastAPI :8000 (127.0.0.1 only, uv, Python 3.12)                   │
 │   sessions · pairing · telemetry · signalling WS · vision ·        │
 │   observations · review · domain packs · ask · demo                │
 │   VisionAdapter → GroundingDINO tiny on MPS (HF cache, offline)    │
 │   SQLite server/data/mappa.db · JPEGs server/data/evidence/        │
 └────────────────────────────────────────────────────────────────────┘
```

Key points:

- The desktop opens `https://localhost:5173`. The phone opens `https://<laptop-LAN-IP>:5173`. Both hit the same Vite server, which proxies `/api` (HTTP and WebSocket) to FastAPI. FastAPI binds to `127.0.0.1` only, so the phone can reach it only through the Vite proxy.
- Video goes phone → laptop browser directly (WebRTC). It never passes through FastAPI.
- The desktop samples frames from its own `<video>` element and posts them to FastAPI. Only one request is in flight at a time; if the previous inference has not returned, the tick is skipped. This is the "drop stale frames" rule, implemented by backpressure.
- Nothing at demo time needs the internet.

## 3.1 Tech choices

| Layer | Choice | Notes |
|---|---|---|
| Frontend | Existing Vite 8 + React 19 + TS + Tailwind v4 | add `react-router-dom`, `maplibre-gl`, `pmtiles`, `@protomaps/basemaps`, `qrcode.react`, `zod`, `vitest` |
| HTTPS on LAN | `mkcert` certificate for `localhost`, `127.0.0.1` and the laptop's current LAN IP, loaded by Vite `server.https` | Phone must trust the mkcert root CA once (Section 10.1). Fallback: `@vitejs/plugin-basic-ssl` self-signed cert with a one-time "proceed anyway" tap on the phone; verify camera access still works on the actual phone. |
| Video | Browser `RTCPeerConnection`, no SFU. Signalling over a FastAPI WebSocket. `iceServers: []` on the LAN (optional STUN only if `STUN_URLS` is set) | See Section 4.4. |
| Map | MapLibre GL JS + `pmtiles` protocol, local `public/maps/ilorin.pmtiles`, style built with `@protomaps/basemaps`, local glyphs/sprites | Keep "© OpenStreetMap contributors" attribution visible. If `VITE_MAP_MODE=online`, use OpenFreeMap `https://tiles.openfreemap.org/styles/liberty` instead. Never use `tile.openstreetmap.org`. Check the current `@protomaps/basemaps` API at install time; it has changed between major versions. |
| Backend | FastAPI + Uvicorn, Pydantic v2, `sqlite3` (stdlib) or SQLModel | Python **3.12** pinned with uv. The machine's default Python 3.15 may not have PyTorch wheels yet. |
| Vision | `torch` (MPS), `transformers`, `Pillow` | Model `IDEA-Research/grounding-dino-tiny`. Fallback `google/owlvit-base-patch32`. Check each model card's licence when downloading; record it in `THIRD_PARTY_NOTICES.md`. Run with `HF_HUB_OFFLINE=1`. |
| Tests | `vitest` (frontend), `pytest` + `httpx` TestClient (backend) | |

## 3.2 Repository layout to add

```
docs/                     this spec
certs/                    gitignored: mkcert cert + key for the current LAN IP
server/
  pyproject.toml          uv project, python = "==3.12.*"
  app/
    main.py               FastAPI app, router registration
    config.py             all env/config values in one place
    db.py                 SQLite connection + schema creation + seed
    security.py           token generation/hashing, loopback guard
    signalling.py         WebSocket hub: one phone + one viewer per session
    routes/               sessions.py, telemetry.py, signalling.py, relay.py,
                          vision.py, observations.py, domain_packs.py, ask.py, demo.py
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
  scripts/download_model.py, benchmark_model.py, export_showcase.py
scripts/
  dev.sh                  detects LAN IP, (re)makes cert if IP changed, starts FastAPI + Vite, prints phone URL
  make_cert.sh            mkcert for localhost, 127.0.0.1 and the LAN IP
public/
  maps/                   ilorin.pmtiles, glyphs, sprites
  demo/                   founder's real photos and clip
  showcase/               exported session.json + evidence JPEGs (Section 15.2)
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

The desktop's video area reads from a `VideoSource` interface (`webrtc | relay | prerecorded`) exposing `getVideoElementOrCanvas()` and a `status`. The FrameSampler only talks to that interface, so switching sources never touches the AI code. A future LiveKit source would be one more implementation.

---

# 4. Pairing, phone capture and streaming

## 4.1 Pairing flow

1. Desktop clicks **Connect phone** → `POST /api/capture-sessions`.
2. Server creates a session: a pairing token (`secrets.token_urlsafe(24)`) and a 6-digit pairing code. It stores **SHA-256 hashes only**. Expiry: 10 minutes.
3. Response gives the desktop `pairingUrl = {PUBLIC_APP_URL}/capture/{token}` and the code. `PUBLIC_APP_URL` is `https://<laptop-LAN-IP>:5173`, set by `scripts/dev.sh`. Desktop shows a QR code (`qrcode.react`), the code in large type, and the URL in small text.
4. Phone opens the URL (or goes to `/pair` and types the code).
5. Phone shows "Join *Mappa session*?" with a privacy note (camera only, no audio, location for map, video not recorded) and a **Join** button. Permissions are requested from this tap (iOS needs a user gesture). If `window.isSecureContext` is false or `navigator.mediaDevices` is missing, show "This page is not secure, so the camera cannot open. See setup step 'Trust the laptop certificate'." instead of a broken camera.
6. `POST /api/capture-sessions/pair` with token or code → server checks hash, expiry and that it has not been used, marks it used, and returns `{ sessionId, phoneSecret }`. `phoneSecret` is a new random secret (hash stored) used for telemetry, signalling and relay.
7. Phone opens the signalling WebSocket and starts WebRTC (Section 4.4). Desktop polls `GET /api/capture-sessions/{id}` every 2 s and opens its own signalling socket once status is `paired`.
8. Desktop shows `LIVE` only when the video is producing frames (`requestVideoFrameCallback`, last frame < 2 s ago).

Rules:
- Pairing code: max 5 failed attempts per session, then the session is `failed`.
- Expired or reused token → 410 with a clear phone message ("This link has expired. Ask for a new code.").
- **Stop session** (desktop) → status `ended`, server sends `{type:"bye"}` on both sockets and closes them; phone stops its tracks and shows "Session ended". Telemetry after that → 403.

## 4.2 Phone capture page `/capture/:token`

Mobile-first, brand styled (Section 7). Shows:
- Session name, Join button, permission explanation.
- Rear camera preview: `<video playsinline muted autoplay>`. Constraints: `{ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 20, max: 24 } } }`. Use the negotiated resolution and show it.
- Stream status pill: Connecting / Live / Reconnecting / Stopped (from `RTCPeerConnection.connectionState`).
- GPS status pill: Acquiring / Located / Low accuracy (> 50 m) / Unavailable, with lat/lon/accuracy as small text.
- A visible "Camera is on" indicator while sending.
- Pause / Resume (`track.enabled = false/true`) and Stop.
- Screen Wake Lock (`navigator.wakeLock.request("screen")`) while live, if supported. Re-request on `visibilitychange`.
- Camera denied → clear instructions for iOS Settings › Safari › Camera and for Chrome site settings. Do not claim connected.
- GPS state is independent of camera state. Camera can be live with location unavailable.

Note: v2 put a Capture Observation button on the phone. **Drop it for this build.** Capture happens on the desktop, from the analysed frame. One capture path is less code and fewer failure modes.

## 4.3 Telemetry

- `navigator.geolocation.watchPosition` with `enableHighAccuracy: true`. Indoors on a hotspot with no internet, the phone has only GPS satellites (no Wi-Fi/cell assistance), so expect slow or no fixes. That is normal; show it honestly.
- Send to `POST /api/capture-sessions/{id}/telemetry` (header `X-Phone-Secret`) at most every 5 s, or sooner if moved > 10 m. Body: `capturedAt` (phone clock), `latitude`, `longitude`, `accuracyM`, optional `headingDeg`.
- Server also stores `receivedAt` (server clock). Use `receivedAt` for matching to frames, because desktop and phone clocks can differ (and may drift further with no internet time sync).
- Do not invent points. If the browser gives none, send nothing and show Unavailable.

## 4.4 Local WebRTC transport (primary)

Signalling: WebSocket `GET /api/signal/{sessionId}?role=phone|viewer` (through the Vite proxy, `wss://`).
- The phone's first message must be `{type:"auth", phoneSecret}`; the server closes the socket if it is wrong. Never put the secret in the URL.
- The viewer socket is a reviewer route (loopback only, Section 6.1).
- The server holds at most one phone and one viewer per session and forwards JSON messages between them unchanged: `offer`, `answer`, `candidate`, `bye`. When the second peer joins, it sends `{type:"peer-joined"}` to the phone, which then (re)sends an offer. A new connection for the same role replaces the old one.

Peer connection:
- Phone is the offerer: `pc.addTransceiver(cameraTrack, { direction: "sendonly" })`. Viewer answers with recvonly and attaches the remote stream to `<video playsinline muted autoplay>`.
- `iceServers: []` by default (same LAN, host candidates only). If `VITE_STUN_URLS` is set (online mode), include it.
- Cap the sender at about 2.5 Mbps (`sender.setParameters` with `encodings[0].maxBitrate`) so a weak hotspot does not stall.
- On `connectionState === "failed"`, the phone re-offers with `iceRestart: true`, up to 3 times, then shows "Connection failed, try the fallback".
- Expected behaviour to verify in Block A: browsers normally hide local IPs behind `.local` mDNS names, but a page that has camera permission (the phone) exposes its real IP, so the laptop can reach the phone directly even if mDNS does not work on the hotspot. **This must be tested on the real hotspot and phone in Block A**, not assumed.

## 4.5 Fallbacks

1. **Frame relay (build in Block D if WebRTC fails the Block A spike, otherwise Block G):** phone draws the camera to a canvas at 6–8 fps, JPEG quality 0.6, 960 px wide, and sends binary frames on WebSocket `/api/relay/{sessionId}/publish` (first message: auth with `phoneSecret`). Server keeps only the latest frame (no queue) and pushes it to the viewer on `/api/relay/{sessionId}/view`. Desktop draws frames to a canvas; the FrameSampler reads from it through the same `VideoSource` interface. Label `DEMO FALLBACK: FRAME RELAY` while in use. On a LAN this is fairly smooth and avoids every WebRTC/ICE issue.
2. **Prerecorded clip:** `public/demo/clip.mp4`, founder-captured real footage, as a `VideoSource`, labelled `PRERECORDED DEMO CLIP`. The real AI still runs on its frames. About 30 minutes of work; always build it.
3. **LiveKit / Cloudflare tunnel:** not built in this version. Note it in the README as the path for a future internet-connected deployment.

---

# 5. Data model (SQLite)

Create tables on startup if missing (no migration framework). Use TEXT UUIDs, ISO-8601 UTC timestamps, JSON stored as TEXT. Column names match v2 where possible so a later Postgres move is mechanical.

```sql
capture_sessions (
  id TEXT PK,
  pairing_token_hash TEXT, pairing_code_hash TEXT,
  pairing_expires_at TEXT, pairing_used_at TEXT, failed_pair_attempts INTEGER DEFAULT 0,
  phone_secret_hash TEXT, device_label TEXT,
  status TEXT NOT NULL,            -- created|paired|ended|failed (LIVE is a UI state from fresh frames, not a DB state)
  transport TEXT,                  -- webrtc_local|relay|prerecorded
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
| `GET /api/health` | desktop | `{ db, vision: {status, model, device}, publicAppUrl, lanIp, certCoversLanIp, mapMode }`. Drives the status pills and the `/demo` checklist. |
| `POST /api/capture-sessions` | reviewer | Create session (Section 4.1). |
| `GET /api/capture-sessions/{id}` | reviewer | Status, last telemetry, transport. |
| `POST /api/capture-sessions/pair` | phone | `{ token? , code?, deviceLabel }` → `{ sessionId, phoneSecret }`. |
| `WS /api/signal/{id}?role=phone\|viewer` | phone (auth message) / reviewer | WebRTC signalling (Section 4.4). |
| `WS /api/relay/{id}/publish`, `WS /api/relay/{id}/view` | phone (auth message) / reviewer | Frame relay fallback (Section 4.5). |
| `POST /api/capture-sessions/{id}/telemetry` | phone (`X-Phone-Secret`) | Store a telemetry point. 403 if session ended. |
| `POST /api/capture-sessions/{id}/end` | reviewer | End session, send `bye`, close sockets. |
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

Reviewer routes accept a request only if the **original client is the laptop itself** (`127.0.0.1` or `::1`).
- FastAPI binds to `127.0.0.1`, so every request reaches it through the Vite proxy. Configure the Vite proxy with `xfwd: true` so it appends `X-Forwarded-For` with the real client address.
- The guard reads the **right-most** `X-Forwarded-For` value (the one Vite appended; anything to its left could be spoofed by the client). If there is no header, it uses the socket peer.
- Desktop at `https://localhost:5173` → loopback → allowed. Phone at the LAN IP → `172.20.10.x` → 403.
- Phone routes (`pair`, `telemetry`, phone side of `signal` and `relay`) are the only ones allowed from the LAN, and they require the pairing token or `phoneSecret`.

Write tests for: loopback allowed, LAN address rejected, a spoofed left-hand `X-Forwarded-For: 127.0.0.1, 172.20.10.3` rejected. Document in the README that this is not real authentication and must be replaced before any deployment.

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

Use the existing tokens and components. App screens follow the brand's **UI cutout pattern**: mist ground, white cards (`Card`), one lime hero card, pill tabs (`PillTabs`), Urbanist interface type. The lime-and-grid poster style (`bg-ground`, `Band`, `Sticker`, Poppins headline) is for the landing page and the pitch moments only. Fonts are already self-hosted via `@fontsource`, so they work offline.

State styling without new colours:
- `LIVE`: navy pill, lime text, small solid dot.
- `CONNECTING` / `RECONNECTING`: white pill, navy text, dashed navy border.
- `OFFLINE` / `ERROR`: navy pill with paper text, plus an explicit word (`STREAM OFFLINE`, `AI VISION OFFLINE`, `INFERENCE ERROR`). The word carries the meaning, not a colour.
- `DEMO / SYNTHETIC`, `DEMO FALLBACK`, `PRERECORDED DEMO CLIP`, `MANUAL LOCATION`: a navy `Sticker`-style tag with crosshatch, always visible on the item.
- Detection boxes: 3 px lime stroke with a 1 px navy outer stroke (readable on any video), label chip navy with lime text: `pothole · 0.42`.
- Map: style the basemap in mist/line/slate tones so it sits inside the brand; lime only for observation pins.
- Icons: 2 px navy line icons only (brand rule). No emoji.

## 7.1 Routes

| Route | Content |
|---|---|
| `/` | Poster-style landing: headline, one band ("Connect a device. Observe the world."), button into `/command`. |
| `/command` | Command centre (below). |
| `/capture/:token` | Phone capture page (Section 4.2). |
| `/pair` | Phone: type the 6-digit code. |
| `/observations/:id` | Observation detail and review. |
| `/demo` | Pre-flight checklist (model ready, cert covers LAN IP, map file present, phone URL), reset button with typed confirmation, prerecorded clip source. |

## 7.2 Command centre layout (1440 px wide; must also work at 1280 for a projector)

- **Header (64 px):** "Mappa · Infrastructure Intelligence", domain `PillTabs` (Government | Insurance | Telecom | Emergency), status pills (Stream, AI, GPS), **Connect phone** button, `DEMO MODE` tag when seeded data is shown.
- **Left column (about 62%):**
  - Live video panel, navy background, 16:9, source label + resolution + `LIVE` pill + **Stop session**.
  - Directly below or beside it: **AI view** panel showing the last analysed frame with boxes, "Analysed 1.2 s ago · 640 ms · grounding-dino-tiny · mps", and an empty-result message when applicable. Clicking a box selects that detection.
  - **Capture observation** button (lime hero style) enabled when a detection (or the whole frame) is selected.
- **Right column (about 38%):**
  - Event timeline (newest first, cap 50 rows in memory): label, model score, frame time, location yes/no, model, and a Capture action. Collapse consecutive identical labels into one row with a count, so 1 fps does not flood the list.
  - Device card: device label, camera state, GPS state, lat/lon, accuracy, last telemetry time, session duration, transport (`Local WebRTC` / `Frame relay` / `Prerecorded`).
  - Ask Mappa card: 5 suggested-question chips plus a text box.
- **Bottom band (320 px):** MapLibre map: phone position (pulsing navy dot with accuracy circle), saved observations (lime pins; synthetic pins hatched and tagged), and the observation list beside it. Map failure → "Map unavailable" with the list still working.
- **Observation drawer** (opens after capture or click): evidence frame with box, metadata, review buttons, and the **Domain lens** panel for the selected domain.

The idle state before pairing must look intentional: a large QR card with "Join the Mappa hotspot, then scan with your phone camera", the 6-digit code and the URL, not an empty black box.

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

Hours are working hours, not clock hours. 18 working hours leaves very little sleep inside 24; if the submission deadline is earlier than the live demo, do Blocks H–I as soon as Block F works and polish afterwards. **At the end of every block the app must run.**

| Block | Hours | Deliverable | Exit check |
|---|---|---|---|
| 0. Downloads | before 0 | Section 0.2 checklist, while online. | All downloads present; offline check passes. If still offline, stop and tell the founder exactly which downloads are missing. |
| A. Spikes | 0–2 | (1) `scripts/benchmark_model.py`: 10 images on `mps` and `cpu`, prints median ms. (2) **Network spike on the real hotspot:** `make_cert.sh`, a throwaway HTTPS page on `https://<LAN-IP>:5173` that opens the phone camera and sends it over a bare `RTCPeerConnection` to the laptop with copy-paste or tiny-WS signalling. | Model median ≤ 2.5 s on mps (else OWL-ViT; else sample every 2–3 s and say so in the UI). Phone camera opens on the LAN HTTPS page; video arrives on the laptop. Record results, phone model and browser in `DECISIONS.md`. **If WebRTC fails, the frame relay becomes the primary transport for Block D.** |
| B. Backend skeleton | 2–4 | FastAPI, SQLite schema, seed (5 synthetic records D-001..D-005 from v2 §17 with a clearly synthetic location), health, domain packs, observations list/detail, review, vision endpoint wired to the adapter. pytest for pairing expiry/reuse, review history, domain-view immutability, loopback guard. | `uv run pytest` green. curl an image to `/api/vision/infer-frame` and get real boxes. |
| C. Command centre shell | 4–6 | Router, command layout with brand, offline map with seeded pins, observation list, drawer, detail page, review buttons, domain tabs + lens panel, Ask Mappa. | Founder can do the whole review/domain/ask part of the demo on seed data, with Wi-Fi off. |
| D. Pairing + phone + video | 6–9.5 | `scripts/dev.sh` (LAN IP, cert, FastAPI, Vite, prints phone URL), QR pairing, capture page, signalling WS, WebRTC (or relay, per Block A), telemetry, device card, phone dot on map, stop session. | Real phone video on the laptop over the hotspot with internet off. |
| E. Live AI loop | 9.5–12 | FrameSampler (1 fps, one in flight, 640 px JPEG), AI view panel with boxes, timeline, status pills, latency display, error/empty/not-configured states. | Pointing the phone at a printed road photo shows real boxes within ~2 s. |
| F. Capture from live | 12–13.5 | Capture observation from the analysed frame, nearest-GPS matching, manual-location picker on the map, evidence storage, map pin appears. | Captured observation survives a desktop refresh and opens in detail with all provenance. |
| G. Fallbacks + polish | 13.5–15 | Prerecorded clip source, frame relay (if not already built), `/demo` pre-flight checklist and reset, idle/empty/error states, 1280 px layout check, README, `.env.example`, `THIRD_PARTY_NOTICES.md`, vitest for bbox scaling and sampler skip logic. | `npm run typecheck && npm run build && npm test && uv run pytest` all green. |
| H. Rehearsal + recording | 15–16.5 | Run the full 4-minute script 3 times on the real phones, hotspot and laptop, with internet off (Section 10). Record the best run (Section 15.1). Export that session (Section 15.2). | Three clean runs; one recording saved locally; `showcase/session.json` exported. |
| I. Showcase + submit | 16.5–18 | Showcase build mode (Section 15.2), deploy it, upload the recording, check both links in a private browser window. Needs internet. | Both links open without sign-in on a phone and a laptop that are not logged in to anything. |

If behind schedule, cut in this order: Ask Mappa free-text box (keep chips) → `/pair` manual code page (keep QR) → frame relay if WebRTC works (keep prerecorded clip) → observation detail page (keep the drawer) → domain lens on the detail page (keep it in the drawer) → **hosted showcase link (submit the recording link alone)**. **Never cut:** honest states, synthetic labels, review history, the four domain lenses in the drawer, **the recording**.

If live phone video is still not working by hour 13, record the run using the prerecorded clip as the source (labelled on screen) so a submission exists, then keep fixing.

---

# 10. Demo-day plan

## 10.1 Network and devices
- **Hotspot phone** turns on its hotspot. **Laptop** and **capture phone** join it. Mobile data on the hotspot phone is optional: nothing needs it. Turning data off on the hotspot phone removes a variable.
- Some hotspots block devices from talking to each other. The `/demo` page shows the phone URL; open it on the capture phone. If it does not load, that hotspot isolates clients: switch hotspot device (an iPhone hotspot and most Android hotspots normally allow it, but test the actual device in Block A).
- The laptop's LAN IP can change between hotspot sessions. `scripts/dev.sh` detects the current IP (`ipconfig getifaddr en0`), regenerates the cert if the IP is not covered, and prints the URL. Always start it after joining the hotspot.
- **Trust the laptop certificate once on the capture phone:**
  - iPhone: AirDrop `$(mkcert -CAROOT)/rootCA.pem` to the phone, install the profile (Settings › Profile Downloaded), then Settings › General › About › Certificate Trust Settings › enable full trust for the mkcert root.
  - Android: Settings › Security › Encryption & credentials › Install a certificate › CA certificate, choose `rootCA.pem`.
  - If that is not possible: use the `basic-ssl` fallback and tap through the browser warning once; confirm the camera still opens.
- Start `scripts/dev.sh` at least 10 minutes before presenting, so the model is loaded and warm (run one inference from `/demo`).
- Charge everything. The hotspot phone drains fast; keep it on a power bank.

## 10.2 Indoor scene
- Before the event, photograph 6–10 real scenes in Ilorin (potholes, drains, poles, streetlights, standing water), safely and while stationary. Print 3–4 at A4/A3. Label each print on the back with where and when it was taken.
- On stage, point the live phone at a print and say so: "This is a photo I took on <street>; the AI is analysing the live camera feed of it." That is honest live inference.
- GPS indoors, with no internet assistance, will be slow or absent. Show the status as is. Use the manual location picker when needed; it is tagged `MANUAL LOCATION`.

## 10.3 Backups, in order
1. WebRTC fails → frame relay, labelled.
2. Phone or hotspot fails → prerecorded clip as the source, labelled; AI still runs live on it. This needs no network at all.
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

Pitch line worth using: "Everything you just saw ran on this laptop and a phone hotspot, with no internet." That is true in this build and it matters for field work in places with weak connectivity.

---

# 11. Environment

`.env.example` (placeholders only):

```env
# Phone URL. scripts/dev.sh sets this from the current LAN IP.
PUBLIC_APP_URL=

# Vision
VISION_PROVIDER=grounding_dino      # grounding_dino | owlvit | none
VISION_MODEL_ID=IDEA-Research/grounding-dino-tiny
VISION_DEVICE=mps                   # mps | cpu
VISION_BOX_THRESHOLD=0.30
VISION_TEXT_THRESHOLD=0.25
HF_HUB_OFFLINE=1                    # set after the model is downloaded

# Frontend (Vite exposes only VITE_* to the browser)
VITE_FRAME_INTERVAL_MS=1000
VITE_FRAME_MAX_SIDE_PX=640
VITE_MAP_MODE=offline               # offline | online
VITE_MAP_PMTILES_URL=/maps/ilorin.pmtiles
VITE_MAP_ONLINE_STYLE_URL=https://tiles.openfreemap.org/styles/liberty
VITE_STUN_URLS=                     # leave empty on the hotspot LAN

# Storage and pairing
DATA_DIR=server/data
PAIRING_TTL_MINUTES=10
CERT_DIR=certs
```

Vite config additions:
- `server.host: "0.0.0.0"`, `server.port: 5173`, `server.strictPort: true`.
- `server.https: { key, cert }` from `CERT_DIR` (fallback: `@vitejs/plugin-basic-ssl` when no cert exists, with a console warning).
- `server.proxy["/api"] = { target: "http://127.0.0.1:8000", ws: true, xfwd: true }`.

Founder setup the README must spell out (these are steps for the founder, not the agent):
1. While online: the Section 0.2 checklist.
2. `mkcert -install` on the laptop, then trust the root CA on the capture phone (Section 10.1).
3. Join the hotspot with laptop and phone, run `./scripts/dev.sh`, open `https://localhost:5173/command`, scan the QR with the phone.

---

# 12. Acceptance tests (must pass before the demo)

Automated:
- Pairing token works once; second use → 410; expired → 410; 6th wrong code → session failed.
- Telemetry without or with the wrong `X-Phone-Secret` → 403; after session end → 403.
- Signalling: phone socket without a valid auth message is closed; messages are forwarded only between the two peers of the same session; a viewer socket from a non-loopback address is rejected.
- Reviewer routes: loopback allowed; LAN address → 403; spoofed left-hand `X-Forwarded-For` → 403.
- Vision response validates against the schema; all bbox values within 0..1.
- `not_configured` adapter returns zero detections (no fake boxes).
- Review `correct` without `newClassKey` → 422; every review appends one history row; `original_class_key` never changes.
- Domain views for all four packs leave the observation row unchanged.
- Insurance/telecom/emergency views contain their required `cannot_conclude` items.
- Ask Mappa `signal_quality` answer contains "No" and cites the telecom limitation.
- Demo reset without the confirm phrase → 400; with it, live captures survive unless the second flag is sent.
- Frontend: bbox → canvas pixel mapping with letterboxing; sampler skips a tick while a request is in flight.

Manual (rehearsal, internet off on all devices):
- The actual capture phone pairs and streams over the actual hotspot.
- Camera denied shows instructions; GPS denied still streams; an untrusted-cert page shows the "not secure" message rather than a broken camera.
- Kill the vision model mid-stream → video continues, `AI VISION OFFLINE` shown.
- Refresh the desktop → saved observations still there; the phone reconnects (peer-joined → new offer).
- Lock the phone screen → desktop shows reconnecting / offline, not LIVE.
- Map renders Ilorin with Wi-Fi off.

---

# 13. Licences (`THIRD_PARTY_NOTICES.md`)

List each with code licence and, separately, weights/data licence, checked against the actual repo or model card at install time: React, Vite, Tailwind, MapLibre GL JS (BSD-3-Clause), `pmtiles` and `@protomaps/basemaps` (check their repos), Protomaps basemap tiles built from OpenStreetMap data (ODbL, "© OpenStreetMap contributors" visible in the map UI), Protomaps fonts/sprites (check basemaps-assets licences), mkcert (development tool, not shipped), FastAPI, PyTorch, Hugging Face Transformers, the Grounding DINO / OWL-ViT checkpoints (read their model cards), qrcode.react, zod. Do not use Ultralytics YOLO (AGPL-3.0). Fonts: Poppins and Urbanist (OFL).

---

# 14. Explicitly not in this build

Native apps; LiveKit or any media server; Cloudflare tunnel; PostGIS/Supabase; assets/assertions/domain_assessments tables; SAM 2; object tracking; multi-phone sessions; route playback; GeoJSON/report exports; LLM-powered Ask Mappa; real auth; hosting the live backend or model (only the static showcase is hosted); continuous recording; any person/face/plate identification; any risk score, RF metric, or incident declaration. These belong in the pitch's roadmap slide, not the build.

---

# 15. Submission: recording link and showcase link

The hackathon requires a link that opens **without signing in**. The live system runs on a laptop, a phone and a hotspot, so it cannot be hosted. Submit both of the links below; the recording is mandatory.

## 15.1 Recording link (required)

- **What to record:** the full 4-minute script (Section 10.4) on the real setup. Capture the laptop screen with macOS screen recording (Cmd+Shift+5 → Record Entire Screen). Also film the phone in hand (a second phone or a short phone screen recording) so viewers can see the camera is real; cut it in as a small inset or a 5-second intro shot.
- **Narration:** short voice-over or on-screen captions. State plainly what is live (phone video, AI inference on the laptop, capture, review) and what is synthetic (the `DEMO / SYNTHETIC` seed records). If the prerecorded clip was used as the source, say so.
- **Length:** 3–5 minutes. Show the AI timing line ("640 ms · grounding-dino-tiny · mps") on screen at least once.
- **Before uploading, check the video for:** faces, number plates, house numbers, or the founder's personal details in the frame or on screen (notifications, browser tabs). Re-record or blur if needed.
- **Hosting:** YouTube (Unlisted) or Google Drive (Share → "Anyone with the link" → Viewer). The founder uploads it from their own account; the agent does not create accounts or upload anything.
- **Check:** open the link in a private/incognito window, signed out. It must play without a sign-in prompt.

## 15.2 Showcase link (static, read-only)

A build of the same React app that runs **with no backend**, from an exported real session. Judges can click through the observation, see the evidence frame and real boxes, review it, switch the four domain lenses and use Ask Mappa.

Export (`uv run python server/scripts/export_showcase.py --session <id>`):
- Writes `public/showcase/session.json`: the session, its observations, the inferences and detections linked to those observations, review history, telemetry points used, domain pack JSON, and the synthetic seed (still flagged `is_synthetic`).
- Copies only the evidence JPEGs of exported observations into `public/showcase/evidence/`. Re-check each one for faces/plates/personal details before publishing.
- Rounds GPS to 3 decimal places (about 100 m) in the export, and the showcase says so, unless the founder chooses otherwise. Do not publish exact home or workplace locations.

Showcase mode (`VITE_APP_MODE=showcase`, `npm run build:showcase`):
- A `DataSource` interface in `src/lib/` with two implementations: `api` (live, FastAPI) and `showcase` (reads `session.json`). Pages and features use only the interface, so the screens are the same code.
- Domain views and Ask Mappa run client-side in showcase mode, using the same pack JSON and the same intent rules. Put the shared rules in one module used by both modes (the Python version for live, a TypeScript port for showcase), with the same test cases on both sides so they cannot drift.
- Review actions are stored in `localStorage` only, with a visible note: "Changes in this showcase are saved only in your browser."
- The live video panel shows the recording (embed the YouTube/Drive video, or the evidence frames as a still sequence) with the `RECORDED SESSION · <date> · NOT LIVE` banner. "Connect phone" is replaced with "Watch the live recording" linking to Section 15.1's video.
- Map uses the online style (`VITE_MAP_MODE=online`, OpenFreeMap) or the `.pmtiles` file served from the static host (check the host's file size limit). Keep the OSM attribution.
- No API calls, no keys, no backend. It must work as plain static files.

Hosting: any static host the founder already has or signs up for (GitHub Pages, Netlify, Cloudflare Pages, Vercel). The founder creates the account and deploys; the agent prepares `dist/` and writes exact deploy steps for one chosen host in the README. For client-side routes, add the host's SPA fallback (e.g. `404.html` copy for GitHub Pages, `_redirects` for Netlify/Cloudflare) or use hash routing in showcase mode.

Check: open the showcase link in a private window on a phone and a laptop, signed out. It must load, show the banner, open the observation, switch all four lenses and answer the signal-quality question.

## 15.3 Submission text template

> **Demo (recording):** <YouTube/Drive link>. Real phone camera streamed to a laptop over a local hotspot; AI inference (Grounding DINO tiny) runs on the laptop. The system runs offline, so it is not hosted live.
> **Interactive showcase (read-only, no sign-in):** <static link>. Replays the real session from the recording; synthetic demo records are labelled.
> **Code:** <repo link, if submitting one>.

Add to the acceptance tests: export contains no observation without an evidence file; showcase build makes zero network requests to `/api`; banner present on every page; both links verified signed-out.
