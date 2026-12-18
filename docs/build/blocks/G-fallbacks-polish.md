# Block G: Fallbacks, docs and polish

Hours 13.5–15.

## Tests first
1. `prerecordedSource.test.ts`: implements `VideoSource`; status and label `PRERECORDED DEMO CLIP` while active; reports unavailable when the clip is missing.
2. `VideoPanel.test.tsx`: the clip option is disabled with the "Add a real clip" message when missing; the label stays visible the whole time the clip source is active.
3. pytest: a session with `transport=prerecorded` produces captures with `source_type=prerecorded_clip` (extend `test_capture.py`).
4. `Demo.test.tsx`: reset button disabled until exactly `RESET DEMO` is typed; "Also delete my live captures" is unchecked by default; health failures show plain "fail" wording.
5. Relay tests from `D-pairing-video.md` if the relay is built in this block.

## G1. Prerecorded clip source (always build)
- `src/features/stream/prerecordedSource.ts` implements `VideoSource` with a looping `<video src="/demo/clip.mp4" muted playsinline>`.
- Selectable from `/demo` and from the video panel ("Use prerecorded clip"). Label `PRERECORDED DEMO CLIP` permanently while active. Sessions using it get `transport=prerecorded`; their captures get `source_type=prerecorded_clip`.
- The real AI runs on its frames through the same sampler.
- If `public/demo/clip.mp4` is missing, the option is disabled with "Add a real clip at public/demo/clip.mp4".

## G2. Frame relay
Build D5-alt from `blocks/D-pairing-video.md` now if it was not built in Block D. Time-box to 1 hour; skip if WebRTC was solid in rehearsal and time is short (record that in `PROGRESS.md`).

## G3. `/demo` pre-flight page
Checklist from `/api/health` with plain pass/fail words: model ready (and warm: "Run test inference" button that sends `public/demo/photos/<first>.jpg`), cert covers LAN IP, map file present, phone URL (large), current transport, DB reachable. Reset button: type `RESET DEMO` to enable; a second checkbox "Also delete my live captures" (off by default).

## G4. States and layout pass
- Every panel has an intentional idle, loading, empty and error state (CORE §8 wording).
- Check `/command` at 1280×720 and 1440×900. Nothing overlaps; the QR card is large enough to scan from 1 m.
- Keyboard focus visible on buttons.

## G5. Docs
- `README.md` (replace the design-system README, keep its design section under "Design system"):
  - What Mappa is (2 lines), what is live, what is synthetic.
  - Founder setup: Block 0 downloads; `mkcert -install`; trusting the root CA on iPhone and Android (steps from `blocks/A-spikes.md`).
  - Demo-day run: join hotspot → `./scripts/dev.sh` → open `https://localhost:5173/demo` → check all green → `/command` → Connect phone.
  - Troubleshooting: page won't load on phone (hotspot client isolation, wrong IP), camera won't open (cert not trusted), no video (switch to relay or clip), no GPS indoors (manual location), AI offline (restart server, check `/demo`).
  - Reviewer guard is not real auth. Limitations list.
- `.env.example` from CORE §9.
- `THIRD_PARTY_NOTICES.md`: code licence and, separately, weights/data licence for: React, Vite, Tailwind, MapLibre GL JS, pmtiles, @protomaps/basemaps, Protomaps tiles (OpenStreetMap data, ODbL), basemaps-assets fonts/sprites, FastAPI, PyTorch, Transformers, grounding-dino-tiny, OWL-ViT, qrcode.react, zod, Poppins, Urbanist. Check each against its repo or model card; mark anything unverified as "to verify".
- `DECISIONS.md`: make sure every block's decisions are there.

## Exit checks
- [ ] Tests above written first; `npm run typecheck && npm run build && npm test` and `uv run pytest` all green (tails only).
- [ ] With Wi-Fi off, the clip source runs and produces real AI results.
- [ ] README steps followed literally on a fresh terminal start the app.
