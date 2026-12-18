# MAPPA build progress

The agent updates this file at the end of every block. Keep it short: it is read at the start of every session.

## Kickoff prompt (founder pastes this to start each session)

> You are building Mappa. Read `docs/build/CORE.md`, then `docs/build/PROGRESS.md`, then only the block file for the next block listed under "Next" below. Do only that block, following CORE §1: session protocol, test-driven development (write each test from the block's Tests first list, see it fail, then make it pass, then refactor) and output hygiene. When its exit checks pass, update PROGRESS.md and DECISIONS.md, commit, and stop with a short report of what passed, what did not, and anything I need to do.

## Status

| Block | Status | Date | Tests (written / passing) | Notes |
|---|---|---|---|---|
| 0 Downloads | done with gaps | 2026-12-18 | 2 smoke tests (1 pytest, 1 vitest) / 2 passing | All exit checks pass. Gap: founder media (`public/demo/photos/`, `public/demo/clip.mp4`) not supplied yet. |
| A Spikes | not started | | exempt (spike) | |
| B Backend | not started | |  | |
| C Command UI | not started | |  | |
| D Pairing + video | not started | |  | |
| E Live AI | not started | |  | |
| F Capture | not started | |  | |
| G Fallbacks + polish | not started | |  | |
| H Rehearsal + recording | not started | |  | |
| I Showcase + submit | not started | |  | |

Statuses: `not started` · `in progress` · `done` · `done with gaps` (list them) · `skipped` (say why).

## Next
Block A (`docs/build/blocks/A-spikes.md`). Founder media is not needed to start it.

## Key decisions (one line each; details in DECISIONS.md)
- Model: _tbd (Block A)_
- Inference median on mps: _tbd_
- Thresholds: box _0.30_, text _0.25_ (starting values)
- Transport: _tbd (Block A: webrtc or relay)_
- Phone / browser / hotspot tested: _tbd_
- `transformers` version: **5.27.1** (pinned), `torch` **2.16.0** (pinned), MPS available. Post-process threshold argument name: _tbd (Block A, check against 5.27.1)_

## Founder tasks outstanding
- [x] Get the laptop online and run Block 0 (done 18 Dec; the connection is slow, about 1 MB/s).
- [ ] Photograph 6–10 real Ilorin scenes safely; print 3–4. Record one short real clip. Put the photos in `public/demo/photos/` and the clip at `public/demo/clip.mp4`. Neither exists yet, and `public/demo/` is missing.
- [ ] Trust the mkcert root CA on the capture phone (Block A2).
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

## Problems and workarounds
- Earlier session committed most of Block 0 (611215c) without updating PROGRESS.md, DECISIONS.md or THIRD_PARTY_NOTICES.md. This session re-ran every exit check instead of trusting the commit message.
- The OWL-ViT weights were missing from the cache: the first download left a config-only snapshot, so the offline check failed with "does not appear to have a file named pytorch_model.bin or model.safetensors". The download stalled at 0 bytes with the default Xet backend. Fix: delete `*.incomplete` blobs and re-run `download_model.py` with `HF_HUB_DISABLE_XET=1`, one process at a time. Parallel runs corrupt the partial blob.
- Grounding DINO tiny was already fully cached and loads offline.

## Notes for later blocks
- Block A/E: check the post-process threshold argument name against `transformers==5.27.1` (older code uses `box_threshold`, newer releases renamed it).
- Block C: the map style must use `glyphs: "/maps/fonts/{fontstack}/{range}.pbf"` and `sprite: "/maps/sprites/v4/light"`. Only Noto Sans Regular, Medium and Italic are on disk.
- Block D: `@vitejs/plugin-basic-ssl` is installed as the HTTPS fallback; `mkcert` is installed but `certs/` is not generated yet (Block A2).
- Block I: re-check licences of all dependencies (only models, fonts, sprites and map data are listed in `THIRD_PARTY_NOTICES.md` so far).

## Session log
- 2026-12-18, Block 0: done with gaps. Exit checks all pass: MPS available (`True`), `HF_HUB_OFFLINE=1` run of `download_model.py` succeeds for both models, `ilorin.pmtiles` (7.2 MB) plus fonts and sprites present, `npm run typecheck` passes, `uv run pytest` 1 passed, `npm test` 1 passed. Tests: 2 harness smoke tests written (exempt from red/green per CORE §1), 2 passing. Gap: founder media missing. A previous session had committed most of the block (611215c) but the OWL-ViT weights were missing from the cache; this session downloaded them and wrote the notices and decisions files.
