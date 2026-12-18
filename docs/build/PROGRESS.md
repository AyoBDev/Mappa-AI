# MAPPA build progress

The agent updates this file at the end of every block. Keep it short: it is read at the start of every session.

## Kickoff prompt (founder pastes this to start each session)

> You are building Mappa. Read `docs/build/CORE.md`, then `docs/build/PROGRESS.md`, then only the block file for the next block listed under "Next" below. Do only that block, following CORE §1: session protocol, test-driven development (write each test from the block's Tests first list, see it fail, then make it pass, then refactor) and output hygiene. When its exit checks pass, update PROGRESS.md and DECISIONS.md, commit, and stop with a short report of what passed, what did not, and anything I need to do.

## Status

| Block | Status | Date | Tests (written / passing) | Notes |
|---|---|---|---|---|
| 0 Downloads | done with gaps | 2026-12-18 | 2 smoke tests (1 pytest, 1 vitest) / 2 passing | All exit checks pass. Gap: founder media (`public/demo/photos/`, `public/demo/clip.mp4`) not supplied yet. |
| A Spikes | done with gaps | 2026-12-18 | exempt (spike) | A1 and A2 both ran. Gaps: benchmark used fallback photos; A2 was on a router, not the demo hotspot; no latency estimate given. |
| B Backend | done with gaps | 2026-12-18 | 188 for the block + 1 opt-in model test / 189 passing (default run), 1 passing (`-m model`) | All three exit checks pass. Gaps: real-model and curl checks used fallback photos from ~/Downloads, not Ilorin scenes; `.env.example` not created (not in this block). |
| C Command UI | done with gaps | 2026-12-18 | 163 vitest (28 files incl. `vite.server.test.ts`) / 163 passing; pytest still 189 passing | Typecheck and build pass. Manual checks done in the built-in browser. Gaps: Wi-Fi was not switched off (see Session log); title shortens to "Mappa · I…" at 1280 wide; no founder photos yet. |
| D Pairing + video | done with gaps | 2026-12-18 | 72 new pytest, 185 new vitest / pytest 285 passing, vitest 348 passing | Manual check done on the ROUTER, not the hotspot. Gaps: see Session log. |
| E Live AI | not started | |  | |
| F Capture | not started | |  | |
| G Fallbacks + polish | not started | |  | |
| H Rehearsal + recording | not started | |  | |
| I Showcase + submit | not started | |  | |

Statuses: `not started` · `in progress` · `done` · `done with gaps` (list them) · `skipped` (say why).

## Next
Block E (`docs/build/blocks/E-live-ai.md`). Blocks A to D are done with gaps (see Status).

Block C files: `src/{App,config}.tsx|ts`, `src/lib/{api,schemas,dataSource,dataSource.api,DataSourceProvider,useAsync}`, `src/pages/{Landing,Command,ObservationDetail,Demo,Design,Placeholder}.tsx`, `src/features/{observations,domains,ask,map}/`, `src/components/ui/{StatusPill,LabelTag}.tsx`, `src/test/{fakeMaplibre,fixtures,render}`, `vite.server.ts` (dev server, HTTPS and proxy options, unit tested), `vite.config.ts`. `/pair` and `/capture/:token` are labelled placeholders for Block D. Running the servers from an agent session needs the sandbox off (ports and the uv cache).

## Key decisions (one line each; details in DECISIONS.md)
- Model: **`IDEA-Research/grounding-dino-tiny` on mps** (OWL-ViT not needed)
- Inference median on mps: **1145 ms**, p90 **1369 ms** (cpu: 2216 / 2990 ms). `VITE_FRAME_INTERVAL_MS` stays 1000.
- Thresholds: box **0.30**, text **0.25** (kept; tested on fallback photos from ~/Downloads, re-check on real demo photos in Block E)
- Transport: **WebRTC** (local, `iceServers: []`) confirmed in Block D on the router; frame relay (D5-alt) NOT built, still the fallback if the hotspot blocks WebRTC
- Phone / browser / hotspot tested: Samsung Galaxy S20 FE 5G, Android 13, Chrome, on a **router** (192.168.0.x), NOT the demo hotspot. Re-test on the real hotspot in Block H.
- `transformers` version: **5.27.1** (pinned), `torch` **2.16.0** (pinned), MPS available. Post-process box threshold argument is **`threshold`** (not `box_threshold`); `text_threshold` is unchanged.
- Grounding DINO returns matched text spans (`road`, `water`, sometimes empty), not prompt phrases. Span mapping (`server/app/vision/labels.py`, pack v1.1.0): blank dropped; exact phrase match; else the first prompt (pack order) whose `matchTerms` appear in the span; anything else is `unmapped` with label `<span> (unclassified)`. A bare `road` is never upgraded to a damage class.
- Reviewer routes (all except `/api/health` and `/api/domain-packs*`) return 403 unless the right-most `X-Forwarded-For` (else the socket peer) is loopback. Hackathon-grade, not real auth; say so in the README (Block I).
- `create_app(settings, clock=None, vision_adapter=None)`; `Settings.seed_on_startup` (default True) is False in tests. Uvicorn entry is `app.main:app` (built lazily via module `__getattr__`).

## Founder tasks outstanding
- [x] Get the laptop online and run Block 0 (done 18 Dec; the connection is slow, about 1 MB/s).
- [ ] Photograph 6–10 real Ilorin scenes safely; print 3–4. Record one short real clip. Put the photos in `public/demo/photos/` and the clip at `public/demo/clip.mp4`. Neither exists yet, and `public/demo/` is missing.
- [x] Trust the mkcert root CA on the capture phone (done in Block A2 on the Galaxy S20 FE, Chrome). Needed again only for a new phone.
- [ ] Before Block H: join the laptop and phone to the real demo hotspot, run `scripts/make_cert.sh`, and repeat the page-load and video check (Block A2 used a router).
- [ ] Hotspot device + power bank for demo day.
- [ ] Record the demo, upload it, deploy the showcase (Blocks H–I).

## Files created so far
- `.gitignore` – ignores `certs/`, `tools/`, `server/data/`, `.venv/`, `public/maps/*.pmtiles`
- `server/pyproject.toml`, `server/uv.lock` – Python 3.12 project; `torch==2.16.0`, `transformers==5.27.1` pinned; pytest config (`-m 'not model'`, `model` marker)
- `server/scripts/download_model.py` – caches Grounding DINO tiny and OWL-ViT base in the Hugging Face cache; run with `HF_HUB_OFFLINE=1` to prove the cache is complete
- `server/tests/test_smoke.py` – pytest harness smoke test
- `package.json`, `package-lock.json` – frontend deps added; `"test": "vitest run"`
- `vite.config.ts` – vitest block (`jsdom`, setup file)
- `src/test/setup.ts` – imports `@testing-library/jest-dom/vitest`
- `src/test/smoke.test.ts` – vitest smoke test (the block said `src/smoke.test.ts`; it sits beside the setup file)
- `public/maps/fonts/Noto Sans {Regular,Medium,Italic}/` – glyph PBFs (committed)
- `public/maps/sprites/v4/light{,@2x}.{json,png}` – sprites (committed)
- `public/maps/ilorin.pmtiles` – 7.2 MB offline extract, bbox 4.45,8.38,4.70,8.60, zoom 0–15 (gitignored, not committed)
- `tools/pmtiles` – go-pmtiles CLI (gitignored)
- `DECISIONS.md`, `THIRD_PARTY_NOTICES.md` – created in this block
- Block A: `server/scripts/benchmark_model.py` (throwaway benchmark; `--model`, `--devices`, `--photos-dir`, `--box-threshold`), `scripts/make_cert.sh` (mkcert for localhost and the LAN IP, writes `certs/`; kept for Block D), `spikes/webrtc.html`, `spikes/webrtc.js`, `spikes/spike_signal.py` (WebSocket relay), `spikes/vite.spike.config.ts` (HTTPS Vite on 0.0.0.0:5173). Run the spike with `server/.venv/bin/python spikes/spike_signal.py` and `npx vite --config spikes/vite.spike.config.ts`.

- Block B (all under `server/`): `app/{config,db,schemas,security,seed,deps,main,network,evidence_files,demo_reset,review,observation_store}.py`; `app/domain/{views.py,packs/*.json}`; `app/vision/{adapter,grounding_dino,owlvit,unavailable,loading,labels,service}.py`; `app/ask/{intents,answers,common}.py`; `app/routes/{vision,observations,domain_packs,ask,demo,evidence,health}.py`; `tests/{conftest,fakes,helpers}.py` and 18 `test_*.py` files; `shared/{ask_cases,domain_view_cases}.json`. `pyproject.toml` gained `pythonpath = ["."]` for pytest.

## Problems and workarounds
- Earlier session committed most of Block 0 (611215c) without updating PROGRESS.md, DECISIONS.md or THIRD_PARTY_NOTICES.md. This session re-ran every exit check instead of trusting the commit message.
- The OWL-ViT weights were missing from the cache: the first download left a config-only snapshot, so the offline check failed with "does not appear to have a file named pytorch_model.bin or model.safetensors". The download stalled at 0 bytes with the default Xet backend. Fix: delete `*.incomplete` blobs and re-run `download_model.py` with `HF_HUB_DISABLE_XET=1`, one process at a time. Parallel runs corrupt the partial blob.
- Grounding DINO tiny was already fully cached and loads offline.

## Notes for later blocks
- Block E: when `dev.sh` started the API, the vision adapter failed to load: `ImportError: cannot import name 'AutoModelForZeroShotObjectDetection' from 'transformers'` (see /tmp/mappa-api.log). Block B's `-m model` test passed earlier, so check the venv/`uv run` environment first. The frame sampler reads `source.getFrameElement()` (a `<video>`) from `usePhoneConnection(...).source`; `phone.pill` is already honest (LIVE only with fresh frames).
- Block G: a phone that locks and unlocks reloads the capture page, and the one-use link then gives 410. Idea: keep `{sessionId, phoneSecret}` in sessionStorage and resume without pairing. Also: `relay` and `prerecorded` `VideoSource`s are not built; `PhoneVideoPanel` already labels them.
- Block H: repeat the D manual check on the hotspot (client isolation, new LAN IP, new cert; `dev.sh` regeneration has only been tested with a stub, because the router gave the same IP). Also run a leftover-session check: a session left `paired` when the laptop page was refreshed stays `paired` until demo reset.
- Block E: `POST /api/vision/infer-frame` returns 503 `model_loading` while loading, 429 `busy` when a frame is in flight (treat as a skipped tick), 404 unknown pack, 400 `invalid_image`. A model failure is a normal 200 with `status: error` and no boxes. Re-check thresholds on the real demo photos (A1 and B used fallback photos from ~/Downloads).
- Block F: create-from-capture (`POST /api/observations`) is not built. Reuse `evidence_files.safe_evidence_path`; `demo_reset.py` already deletes evidence rows and files.
- Block D: the `capture_sessions` table exists and demo reset ends or deletes sessions, but no session or pairing routes exist yet. Use `security.hash_secret / new_token / new_pairing_code`.
- Block C: API shapes are in `server/app/schemas.py`. Lists are plain JSON arrays. Observations carry `evidenceUrl` like `/api/evidence/<id>`.
- Block I: README must say the reviewer guard is not real auth. `.env.example` (CORE section 9) is not created yet.
- Block D: do not name any Python file `signal.py` (it shadows the stdlib). The spike signalling relay is a reference only; rebuild it test-first.
- Block H: repeat A2 on the real hotspot (client isolation, new LAN IP, new cert). Get a latency measure (film phone clock and laptop together).
- Block C: the map style must use `glyphs: "/maps/fonts/{fontstack}/{range}.pbf"` and `sprite: "/maps/sprites/v4/light"`. Only Noto Sans Regular, Medium and Italic are on disk.
- Block D: `@vitejs/plugin-basic-ssl` is installed as the HTTPS fallback; `mkcert` is installed but `certs/` is not generated yet (Block A2).
- Block I: re-check licences of all dependencies (only models, fonts, sprites and map data are listed in `THIRD_PARTY_NOTICES.md` so far).

## Session log
- 2026-12-18, Block D: done with gaps. Tests written first, per part: `test_pairing.py` (21), `test_telemetry.py` (14), `test_dev_config.py` (4), `test_signalling.py` (26), `test_dev_script.py` (7); vitest `telemetryThrottle`, `useFrameFreshness`, `phonePublisher` (20), `webrtcViewerSource`, `streamPill`, `sessionApi`, `wakeLock`, `describeDevice`, `deviceState`, `DeviceCard`, `Pair`, `Capture` (27), `ConnectPhoneCard` (22), accuracy ring, Command and App cases. First red runs seen: pairing 17 failed / 4 passed (routes 404); telemetry 14 failed; signalling 25 of 26 failed (route missing); stream units failed on missing modules; Capture failed on missing page; dev.sh 7 failed (script missing). Final: pytest 285 passed (+72), vitest 348 passed (+185 from 163), `npm run typecheck` and `npm run build` clean. Honest TDD notes: `test_dev_config.py` and `DeviceCard.test.tsx` passed on their first run because the code (public-URL fallback; card) was written in the same step, so there was no separate red run for them; four pairing tests passed in the first red run only because they expect 404. Tests changed deliberately: `test_signalling` replaced-phone test now reads the `peer-joined` first (test ordering mistake); `accuracyRing` 10 m at zoom 16 is about 8.5 px, not 27 (test arithmetic mistake); `Command` header test now expects Connect phone enabled; `App` placeholder test replaced by real `/pair` and `/capture` tests; `StatusPill` wording table gained 5 states. Bugs found by tests: an unbound variable in `dev.sh` (`local ip=... base=...$ip`); wake-lock test listener leak. Bug found by the manual check: after a stream went quiet the pill read CONNECTING (WebRTC still says connected for ~30 s); fixed test-first so a stream that was live reads RECONNECTING. Manual check on the ROUTER (laptop 192.168.0.6, Galaxy S20 FE 192.168.0.13): (1) both on router Wi-Fi: done. (2) `dev.sh` ran, both servers up; it did NOT regenerate the cert because the cert already covered 192.168.0.6; regeneration only unit tested. (3) Connect phone showed QR and 6-digit code. (4) QR scan loaded the page with no cert warning, Join worked, telemetry arrived (204s). (5) LIVE with video playing. (6) Lock: first try CONNECTING (pill bug, fixed); unlock reloaded the phone page (link already used, 410), so no auto-resume; after the fix, LIVE changed to RECONNECTING in about 10 s. (7) Stop session: server marked the session `ended` (log and DB), laptop returned to no phone; the phone showed "Join Mappa session?" because Chrome had reloaded the page, so "phone side stops its camera on bye" is unit tested but not seen on the real phone. Skipped: frame relay (not needed), hotspot test (open for Block H), `vite.server.ts` unchanged (no need). Not done: no web search for build-vs-adopt (used CORE's stack, recorded in DECISIONS.md).
- 2026-12-18, Block C: done with gaps. Written across two sessions (the first ran out of credit with the work uncommitted). First red runs seen this session: `App.test.tsx`, `Command.test.tsx` failed on the missing `pages/Command`; 6 `Demo.test.tsx` tests failed with a Router context error; `vite.server.test.ts` failed on the missing module. Tests-first list (items 1-9) all exist and pass. Final: `npm test` 163 passed, `npm run typecheck` clean, `npm run build` ok, `pytest` 189 passed. Test changed deliberately: `Demo.test.tsx` now renders `Demo` inside a `MemoryRouter`, because the page has a `Link` back to `/command` and the test was wrong to render it bare. Type fixes: `@types/node` added to `tsconfig.app.json` `types` for the `node:fs` import in `mapStyle.test.ts`; `MappaMap` marker effect cleanup returns nothing. Manual checks (FastAPI on 8000, Vite on 5173, built-in browser): `/command` shows 5 hatched pins tagged `DEMO / SYNTHETIC` on the offline Ilorin map from `/maps/ilorin.pmtiles`; zero requests to any non-localhost host (Wi-Fi itself was not switched off, so this is the evidence instead); confirmed D-001 in the drawer, a full reload of `/observations/D-001` still showed Confirmed with its history row; demo reset afterwards restored seed state. Layout at 1440 and 1280: no horizontal overflow, map and list visible in the bottom band; right column scrolls inside `main`. Bugs found by the manual pass and fixed: (1) maplibre worker failed to load in dev, fixed with `optimizeDeps.exclude: ["maplibre-gl"]`; (2) map container had height 0 because maplibre CSS sets `position: relative` on it, so the container now fills a sized parent instead of using `absolute inset-0`; (3) header was 1501 px wide at 1440, tightened. These two UI bugs have no automated test (layout is manual per CORE §1).
- 2026-12-18, Block B: done with gaps. Tests written: 188 for the block in 18 files, covering every item on the Tests first list plus label mapping, pack and evidence routes, observation list/detail and the network helper; plus `test_model_real.py` (opt-in). First red runs: `test_db.py` failed `No module named 'app'`, then `'app.db'` (module missing); `test_domain_views.py` 15 failed / 1 passed (404, route missing); vision and label tests 38 failed / 2 passed (404); review and observation tests 17 failed / 6 passed (404); ask tests 44 failed / 1 passed (404); reset, health, packs and evidence 21 failed / 6 passed (404). Final: `uv run pytest` 189 passed, 1 deselected; `HF_HUB_OFFLINE=1 uv run pytest -m model` 1 passed (6.5 s). Manual curl on 3 fallback photos against the real server: `status completed`, `mps`, 784 to 1569 ms, model name and version returned, boxes within 0..1. Honest TDD notes: `schemas.py`, `config.py`, `main.py`, `deps.py` and the pack JSON were written as scaffolding right after the first red of the test that needed them; several first reds were import errors for a missing module; `conftest.py` was rewritten once because the first version imported `app.main` at module top.
- 2026-12-18, Block A: done with gaps. A1: grounding-dino-tiny, mps median 1145 ms / p90 1369 ms, cpu 2216 / 2990 ms; thresholds 0.30 / 0.25 kept; `threshold` is the box argument name in transformers 5.27.1. A2: WebRTC video arrived from a Galaxy S20 FE (Android 13, Chrome) on a router Wi-Fi with a trusted mkcert cert (rtt 24 ms, 17 fps, 480x640). Gaps: fallback photos, router instead of hotspot, no latency estimate. No tests (exempt).
- 2026-12-18, Block 0: done with gaps. Exit checks all pass: MPS available (`True`), `HF_HUB_OFFLINE=1` run of `download_model.py` succeeds for both models, `ilorin.pmtiles` (7.2 MB) plus fonts and sprites present, `npm run typecheck` passes, `uv run pytest` 1 passed, `npm test` 1 passed. Tests: 2 harness smoke tests written (exempt from red/green per CORE §1), 2 passing. Gap: founder media missing. A previous session had committed most of the block (611215c) but the OWL-ViT weights were missing from the cache; this session downloaded them and wrote the notices and decisions files.
