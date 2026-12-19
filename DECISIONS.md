# Decisions

One entry per decision: date, block, what, why.

## 18 Dec 2026, Block 0

1. **Pinned versions.** `torch==2.16.0` and `transformers==5.27.1` are pinned exactly in `server/pyproject.toml` (other packages use `>=`, with exact versions fixed by `server/uv.lock`). Why: the vision code in Block A/E depends on the processor post-processing API, which changes between transformers releases.
2. **Both models are Apache-2.0** (read from the model card metadata). Recorded in `THIRD_PARTY_NOTICES.md`. Grounding DINO tiny stays the primary choice; OWL-ViT is the fallback.
3. **Offline check scope.** The "offline cache" exit check is run with `HF_HUB_OFFLINE=1`, which proves the cache is complete without turning Wi-Fi off. `HF_HUB_OFFLINE=1` makes the Hugging Face client refuse every network call, so this is an equivalent test.
4. **Font set.** Only Noto Sans Regular, Medium and Italic glyphs are copied. Those are the fonts `@protomaps/basemaps` references for Latin text. Noto Sans Devanagari is also referenced but only for Indic scripts, so it is not needed for Ilorin.
5. **Sprites.** Copied `v4` light sprites (1x and 2x) to `public/maps/sprites/v4/`. The Block C map style must point at `/maps/sprites/v4/light`.
6. **Map extent.** Bounding box `4.45,8.38,4.70,8.60`, max zoom 15, as the block specifies. The file is 7.2 MB.
7. **Smoke test location.** The vitest smoke test is `src/test/smoke.test.ts` (the block said `src/smoke.test.ts`). It sits beside `src/test/setup.ts` so test support files live in one folder. Vitest finds it either way.
8. **Slow-network handling.** The OWL-ViT weights (about 613 MB) download at about 0.8 MB/s on this connection, and the Hugging Face client stalled twice. Decision: run one detached download with `HF_HUB_DISABLE_XET=1` (the default Xet backend sat at 0 bytes, the plain HTTP backend streamed), poll it, and never run two at once (parallel runs corrupt the `.incomplete` blob).

## 18 Dec 2026, Block A

1. **Model: `IDEA-Research/grounding-dino-tiny` on `mps`.** 10 images resized to a 640 px long side, 1 warm-up excluded, `HF_HUB_OFFLINE=1`, torch 2.16.0, transformers 5.27.1. mps: median **1145 ms**, p90 **1369 ms** (min 779, max 1370). cpu: median 2216 ms, p90 2990 ms. The rule (mps median <= 2500 ms) is met, so OWL-ViT was not benchmarked and `VITE_FRAME_INTERVAL_MS` stays 1000. Time covers preprocessing, forward pass and post-processing. No MPS fallback was needed (`PYTORCH_ENABLE_MPS_FALLBACK` not set).
2. **Benchmark images are a fallback.** `public/demo/photos/` does not exist, so the script used the first 10 JPEGs over 50 KB in `~/Downloads` (IMG_0029, IMG_0204, IMG_0211, IMG_0229, IMG_9971 and five PHOTO-2026-11-*.jpg). They are not curated Ilorin road-defect scenes. The timings are valid. The threshold judgement is weak and must be repeated on the real demo photos in Block E.
3. **Post-process threshold argument name in transformers 5.27.1:** `processor.post_process_grounded_object_detection(outputs, input_ids, threshold=0.25, text_threshold=0.25, target_sizes=None, text_labels=None)`. The box threshold is **`threshold`**, not `box_threshold`. Verified with `inspect.signature`. The benchmark picks the name from the signature at run time. Block E should pass `threshold=` and `text_threshold=` explicitly.
4. **Starting thresholds: box 0.30, text 0.25 (unchanged).** Sweep on mps: at box 0.20 there were many junk detections with an empty label string (scores 0.20 to 0.25) plus weak `pothole 0.28/0.29`, `drainage channel 0.29` and `water 0.26`. At 0.40 and 0.50 most images returned nothing (0.50 kept only 2 of 10 images). At 0.30 the junk is gone and the output is mostly `road` 0.32 to 0.64 and `street light` 0.53 (image01). Nothing obviously wrong was seen, but see decision 2.
5. **Label handling for Block E (found in the benchmark).** Grounding DINO returns the matched text span, not the prompt phrase. `cracked road` comes back as `road`, `standing water` as `water`, and low-score spans can come back as an empty string. Block E must map spans to class keys (substring match on the prompt phrases), drop empty labels, and decide what to do with the generic `road` span. The `labels` key is deprecated in favour of `text_labels`.
6. **Transport: WebRTC (local, `iceServers: []`).** Phone and laptop were on the same router Wi-Fi `192.168.0.x` (laptop `192.168.0.6`), over HTTPS with an mkcert cert. The phone page loaded with no certificate warning, `isSecureContext` was true, the rear camera opened, and the laptop received live video. Laptop stats: `rtt=24ms`, `decoded=2526`, `480x640`, `fps=17`, `frame callbacks=1537`. The signalling log showed offer, candidates, answer, candidates. The founder did not give a visual delay estimate, so latency is recorded from stats only. Block D builds WebRTC as primary and keeps frame relay as the fallback.
7. **Device tested:** Samsung Galaxy S20 FE 5G, Android 13, Chrome. Network: a normal router on `192.168.0.1`, not a phone hotspot (the founder asked to use the router). **Not tested: the actual demo hotspot.** Client isolation and hotspot behaviour on the demo-day device are unverified. Block H must repeat the page-load and video check on the real hotspot and re-run `scripts/make_cert.sh` there, because the LAN IP changes.
8. **Spike code is throwaway.** `spikes/` (`webrtc.html`, `webrtc.js`, `spike_signal.py`, `vite.spike.config.ts`), `server/scripts/benchmark_model.py` and `scripts/make_cert.sh`. Nothing in `src/` or `server/app/` imports them (checked with grep). The signalling file is `spike_signal.py` because `signal.py` shadowed the stdlib `signal` module and broke `import websockets`. The spike Vite config uses `configFile: false` and `optimizeDeps.noDiscovery` so it does not scan the app. `scripts/make_cert.sh` is kept for Block D.
9. **Cert trust.** The mkcert root CA `rootCA.pem` was copied to `/tmp` as a `.crt` and served once over plain HTTP on the LAN so the phone could download it. The server was then stopped. `rootCA-key.pem` was never served.


## 18 Dec 2026, Block B

1. **Label mapping lives in `server/app/vision/labels.py`.** Order: blank spans are dropped; exact case-insensitive match; else the prompt sharing the most whole words, with "phrase contains the span" (span of 3+ characters) as the tiebreak score; ties go to the first prompt in pack order; no match gives `classKey: unmapped` with the raw span as the label. The 3-character floor stops a span like `a` matching everything.
2. **Known weakness, left as specified.** The span `road` maps to `possible road crack` in the government pack, and real photos often return a near full-frame `road` box. Flagged for Block E instead of hidden here.
3. **Boxes are clamped, not rejected.** Model boxes are clipped to the 0..1 frame by corner, so `BBox` validation never fails on a box a few pixels past the edge.
4. **Vision route statuses.** Model loading gives 503 `model_loading` (nothing stored). `not_configured` and `error` adapters give 200 with that status and no boxes, and store one inference row. An exception during inference gives 200 `status: error` and the server stays up. A busy lock gives 429 `busy` and stores nothing.
5. **No frame is stored by the vision route.** Only the inference row, the detection rows and the raw detections (phrase, score, box) in `raw_response`. The frame is resized so its long side is at most 800 px and is never upscaled.
6. **Reviewer guard scope.** Every route except `/api/health` and `/api/domain-packs*` requires a loopback original client. Health and packs are open so the phone page can check the server. `certCoversLanIp` reads the certificate's alternative names with `openssl x509 -text`, so no new Python dependency was added.
7. **One error shape.** All errors, including FastAPI validation errors (422 `validation_error`) and unexpected errors (500 `internal_error`), return `{error:{code,message,requestId}}`.
8. **Correct action.** `correct` sets `label` to the pack label for that class key (first pack that has it), else the key written as words. `original_class_key` is never written after creation.
9. **Ask Mappa matching.** Whole words only, so `surfing` does not match `rf`. Intent order is signal, insurer, needs_review, by_category, session_summary, so a question that mentions both signal and insurance gets the safe "No." answer. Session summary without a session counts live records only and reports the synthetic count separately.
10. **Seed and demo reset.** Seed is idempotent and runs at startup (`seed_on_startup`). Reset deletes synthetic observations with their review rows, evidence rows and files, deletes `is_demo` sessions, ends other open sessions, then re-seeds. With `includeLiveCaptures` it also deletes live observations and all session data. A missing or wrong `confirm` gives 400 `confirmation_required`.
11. **Offline model loading.** The caller sets `HF_HUB_OFFLINE=1`; the real-model test and the manual curl ran with it set. `pythonpath = ["."]` was added to the pytest config so tests can import `app`.
12. **Explicit threshold arguments.** Grounding DINO is called with `threshold=` and `text_threshold=` and reads `text_labels`, as Block A found.


## 18 Dec 2026, Block B fix: label mapping needs match terms

1. **Problem.** A partial span was mapped to any prompt whose phrase contained it, so a bare `road` became `possible road crack`. That overstates what the model saw (CORE section 2, rule 1).
2. **Rule now (supersedes Block B decision 1 and 2).** Every prompt has a `matchTerms` list. A span maps to a prompt only if it equals the phrase (exact match wins) or contains one of that prompt's match terms (case-insensitive substring); several matches take the first prompt in pack order. Anything else is `classKey: unmapped` with the label `<raw span> (unclassified)`, shown but never upgraded. Blank spans are still dropped.
3. **Terms.** Government: pothole, crack, standing/puddle, drain, street light/streetlight/lamp, sign. Insurance: building, entrance, fence, roof, standing/puddle, damaged wall/cracked wall/broken wall. Telecom: pole, cabinet, antenna, cable, street light/streetlight/lamp, building. Emergency: standing/puddle, fallen tree, smoke, blocked, debris/rubble, damaged road/road damage. Terms are lowercase (a test checks this).
4. **Side effects.** All four packs are version 1.1.0, and `promptSetVersion` on new inferences is `1.1.0`. `GET /api/domain-packs/{id}` now includes `matchTerms` on each prompt. Block E no longer needs to decide what to do with a whole-frame `road` box: it shows as `road (unclassified)`. Block E may still choose to hide whole-frame boxes for clarity.


## 18 Dec 2026, Block C: command centre

1. **Adopt, do not build.** Routing, map and validation use existing libraries: `react-router-dom`, `maplibre-gl` with `pmtiles` and `@protomaps/basemaps`, `zod`. All are widely used, actively released and permissively licensed; nothing custom was needed for these jobs.
2. **DataSource seam.** Pages only use the `DataSource` interface via a provider, so the Block I showcase can swap in a read-only implementation without touching pages.
3. **Dev server options live in `vite.server.ts`.** A small pure function builds host, port, proxy and HTTPS (mkcert files if both exist, else `@vitejs/plugin-basic-ssl` with a warning), so it is unit tested instead of only checked by hand.
4. **maplibre is excluded from Vite pre-bundling** (`optimizeDeps.exclude`). Pre-bundling moves it away from its worker file and the map failed with "Worker failed to load" in dev.
5. **Header trade-off.** The status pills keep their full honest wording, so at 1280 wide the product title truncates (full text in a tooltip) rather than the pills shortening. Revisit if it looks wrong in the recording.
6. **Demo link** moved from the header to the Device card to save width.


## 18 Dec 2026, Block D: pairing, phone page and video

**Build or adopt.** Video uses the browser's own `RTCPeerConnection`; QR uses `qrcode.react`; nothing new was installed. Options considered: LiveKit and other media servers (ruled out by CORE section 11), wrappers such as `simple-peer` and `peerjs` (extra dependency and its own signalling; the native API plus a 70-line hub is enough for one phone and one laptop on a LAN, and Block A proved it on the Galaxy S20 FE), `qrcode.react` (already chosen in CORE section 4, widely used, MIT). This relied on CORE's recorded stack and Block A's result, not a fresh web search.

1. **Signalling protocol additions.** The server sends `{"type":"ready"}` to a socket once it is registered (so a client knows an offer will not be dropped, and tests do not race) and `{"type":"peer-left"}` to the other peer when one side disconnects (so the laptop can say RECONNECTING sooner than ICE timeouts). `peer-joined` goes to the phone whichever side arrives second. Anything other than `offer`, `answer`, `candidate` and `bye` is dropped. A replaced socket is closed with 4409; refused viewers get 4403, unknown sessions 4404, bad phone auth 4401, an unknown role 1008.
2. **Wrong pairing codes.** A wrong code cannot be tied to a session, so it counts against the newest open (unused, unexpired) session. Five wrong codes mark it `failed`, after which even the right code gets 410. An unknown link token is 404 and is not counted (192-bit tokens are not guessable).
3. **Pairing order on the phone.** Join pairs first, then opens the camera, as the block says. GPS starts after pairing and does not depend on the camera, and "Try again" after a denied camera reopens the camera without pairing a second time (a link can be used once).
4. **Fresh peer connections.** The phone builds a new `RTCPeerConnection` for each `peer-joined` (a new viewer cannot continue an old DTLS session); `iceRestart` re-offers on the same connection, at most 3 times in a row. The viewer reuses its connection only when an offer carries the same DTLS fingerprint as before; a different fingerprint means a new phone connection, so it builds a new one.
5. **LIVE is computed, not reported.** The stream pill is LIVE only when the source says `connected` and a video frame was decoded in the last 2 s (`useFrameFreshness`). The header GPS pill is derived from the age and accuracy of the last stored point (fresh and within 50 m, low accuracy, or no point for 15 s).
6. **Server details.** Timestamps are `datetime.isoformat()` like the rest of the backend (`+00:00`). Telemetry answers 204. A wrong secret, an unknown session and an ended session all give the same 403, so nothing leaks. `PUBLIC_APP_URL` builds the pairing link; when it is empty the request's own host is used.
7. **`scripts/dev.sh` details.** The certificate check reads `openssl x509 -text` (same method as `/api/health`). `--check` runs the IP and certificate steps and prints the URLs without starting anything; `LAN_IP_COMMAND`, `MAKE_CERT_COMMAND` and `CERT_DIR` can be overridden, which is how it is tested. `make_cert.sh` now accepts `LAN_IP` from the environment.
8. **No change to `vite.server.ts`.** Its existing options (all interfaces, fixed port, `/api` proxy with `ws: true` and `xfwd: true`, mkcert files) already carry the signalling socket and the client address, so there was nothing to extend.
9. **Frame relay (D5-alt) not built.** It is built only if WebRTC fails the manual check; `VideoSource` already allows a relay source.
10. **Pause is `track.enabled`**, and the page says "Camera is paused" while it is off. The unused `Placeholder` page was deleted now that `/pair` and `/capture/:token` are real.

## 2026-12-18, Model-load race fix (between Blocks D and E)

**Build or adopt.** Nothing to adopt; this is a defect fix in our own adapter code.

1. **Resolve classes on the main thread.** `TransformersAdapter.start()` now calls `resolve_model_classes()` (imports torch and the transformers classes) on the calling thread, then starts the loader thread, which only runs the slow `from_pretrained()`. transformers resolves attributes lazily, and doing that in the background thread while the app started once raised `ImportError: cannot import name 'AutoModelForZeroShotObjectDetection'`.
2. **Honest failure.** If resolving or loading fails, status is `error` and `/api/health` returns `vision.reason` (for example `OSError: ...`). `reason` is omitted when there is no failure. The UI maps `error` to AI VISION OFFLINE, never `ready`.

## 2026-12-18, Phone resumes after a page reload (between Blocks D and E)

**Build or adopt.** Nothing to adopt; a 60-line sessionStorage wrapper (`resumeStore.ts`).

1. **What is stored.** After a successful pair with a link token, `{ sessionId, phoneSecret }` goes in `sessionStorage` under that token. It never goes in a URL. A typed six-digit code is not remembered (no token to key on).
2. **Resume.** On load, a stored entry for this token skips pairing and starts GPS, camera, wake lock and the signalling publisher with the stored secret (the laptop sends `peer-joined` again, so the phone re-offers).
3. **When it is forgotten.** The person taps Stop; the laptop ends the session (`bye`); or telemetry is refused with 403. The 403 case shows "Session ended. Ask for a new code." Closing or reloading the page keeps the entry.
4. **Known limit.** The phone has no phone-authenticated "is this session alive" call, so an ended session is discovered by the first telemetry 403 (needs a GPS fix) or by the signalling socket being refused. Without a fix, the camera preview can show for a while on an ended session. Not fixed here.
5. **A reused token with no stored entry** still gets 410 and the expired message.

## 2026-12-18, Block E: live AI loop

**Build or adopt.** No library: the sampler, client and panels are small and tied to our own API, and CORE fixes the stack. No web search was run.

1. **Boxes are DOM buttons, not a canvas.** The block said "draw on a canvas". Boxes are absolutely positioned buttons over the analysed `<img>`, placed with `mapBBoxToCanvas`. Reason: they can be clicked, focused and tested in jsdom, which has no canvas. A box the frame cannot contain is not drawn.
2. **Status wording kept from `StatusPill`** (`AI VISION READY`, not `AI READY`), so the header and the AI view agree.
3. **Status rule.** The server's health wins unless it says `ready`; then the latest frame decides (`failed` network error → offline, model `error` → INFERENCE ERROR, 503 `model_loading` → loading). A health `error` shows as AI VISION OFFLINE with the reason. Health is polled every 5 s; a reachable server clears an old "could not reach it".
4. **Only fresh video is analysed.** The sampler runs while `phone.framesAreFresh` is true, so a frozen picture is never analysed. `busy` (429) is a skip, not a status.
5. **Timeline.** The hook keeps the last 50 detections; the component collapses consecutive equal labels and shows at most 50 rows. Capture buttons are disabled until Block F.
6. **Interval and thresholds unchanged.** 1000 ms, grounding-dino-tiny on mps (about 1.1 s median), box 0.30, text 0.25. There are no photos in `public/demo/photos/`, so the thresholds were not re-checked on demo scenes.

## 2026-12-18, Block E2: reliability fixes and road users

**Build or adopt.** No library: three small fixes and one extra prompt set on the existing model. No web search was run.

1. **API supervised on its own in `dev.sh`.** The API restarts after 2 s, up to 5 times in 60 s, then the script stops restarting and says so; Vite always keeps running. If Vite exits, everything stops. Ctrl+C stops both. Commands, waits and limits are overridable by environment variables so the script is tested with stub commands.
2. **Video recovery.** The phone replaces its peer connection and offers again when its signalling socket reopens and the old connection is not `connected`; it ignores `peer-joined` while connected (no flapping). The viewer sends `viewer-ready` on a reopened socket (not on the first open) when its connection is not `connected`; the server relays it to the phone as `peer-joined`, never across sessions. The viewer keeps the existing rule: same DTLS fingerprint means an ICE restart on the same connection, a new fingerprint means a new connection (a fresh connection cannot answer an ICE restart of an established one).
3. **Road users are not a domain pack.** `road_users.json` lives beside the packs but `load_packs()` skips it, so the four packs and `/api/domain-packs` are unchanged. `combine_prompts` puts pack prompts first and drops a road-user phrase the pack already has.
4. **Combined, not alternating.** Benchmark on 10 fallback photos from ~/Downloads (not Ilorin scenes), grounding-dino-tiny on mps, 12 phrases: pack prompts alone median 920 ms (p90 1277 ms); pack + road users median 935 ms (p90 1164 ms). The 2000 ms limit is not near. Of the pack-only spans, 2 did not come back in the combined run (`street light` in one image, a bare `road` in another); people were found in 3 of 10 photos and a motorcycle in 1. Judged not to be "obvious pack detections disappearing", so the default stays combined and the alternating sampler (test 3) was not built. Re-run `server/scripts/benchmark_model.py --with-road-users` on the real demo photos before Block H.
5. **Ask Mappa.** Questions that mention people or vehicles get a presence-only answer ("detected as present"), with no counts of people, no identity and no plates. In the general category answer all road-user classes group under "people and vehicles".
6. **Blur is built but not yet used.** `privacy.blur_regions` (10 % padding, Gaussian radius 12 px at the 640 px working size, input never modified). Block F must call it before writing evidence (note added to `blocks/F-capture.md`).
7. **Pack JSON was rewritten by a script**, which expanded some compact one-line prompts onto several lines. Content is unchanged apart from version 1.2.0, the six road-user `relevance` keys and the new `cannotConclude` items.

## 2026-12-18 Block F step 1: founder decisions from the E2 notes
- **Merged spans:** a span matching several different prompts is `unmapped`, labelled `mixed: <span> (unclassified)`. Reason: choosing the first prompt (a pothole for "pothole standing water drainage channel") is a claim the model did not make.
- **Sampler catch-up:** next frame as soon as the previous result returns, minimum 1000 ms between sends, one in flight. Reason: the AI view lagged 1.3 to 3 s with the fixed tick.
- **Viewer layout:** stays for Block G.
- **Drawer test flake:** the full vitest suite was run 3 times, 491 passing each time, so no change was needed.

## 2026-12-18 Block F: capture
- **Build vs adopt:** no search was run (no existing open-source tool does "save an analysed frame as evidence with blur, hash and GPS match" for this schema). Built with Pillow (already a dependency) and the existing `privacy.blur_regions`.
- **Blur scope:** all `person_present` boxes of the inference are blurred, whichever detection is saved. A frame without a person is stored exactly as sent; a frame with one is re-encoded (JPEG 92) after blurring and the stored hash is of that file.
- **Same image twice:** one file and one `evidence_assets` row, two observations.
- **GPS match:** nearest `received_at` to the server clock within 30 s (either side); else both manual coordinates; else none. The 30 s lives in `server/app/config.py` and `src/config.ts` (`GPS_MATCH_WINDOW_MS`) for the dialog's wording.
- **Session must exist and own the inference** (400 otherwise, nothing written).
- **Timeline capture:** each timeline event keeps its own analysed frame (at most 50 small JPEGs in memory), so an older row captures the frame it came from.

## 2026-12-18 Block G: fallbacks, pre-flight page, viewer layout
- **Build vs adopt:** no search run. Everything is a small addition on the existing stack (a `<video>` for the clip, a read-only checklist, Tailwind grid).
- **Thresholds kept at box 0.30 / text 0.25.** Re-checked on the founder's 9 real photos (grounding-dino-tiny, mps, benchmark prompt of 6 labels, median 946 ms, p90 1233 ms at 0.30/0.25). At 0.25/0.20 the model adds weak boxes (traffic sign 0.25 to 0.30, standing water 0.25 to 0.30 on images 3 and 5) and relabels the bare `road` on the smooth road (images 3) as `cracked road 0.50`; the two missed damage cases only come back weakly (images 6: pothole 0.27 twice; images 9: standing water 0.25). At 0.40/0.30 real findings fall away (cracked road 0.56, drainage channel 0.31, street lights 0.30 to 0.36 vanish) and only pothole 0.40 and standing water 0.40 survive. Neither pair is clearly better, so no change. Known app results from the founder (standing water 0.52 in images.jpeg, false "possible road crack" 0.62 in images 3.jpeg, damage missed in images 6 and 9) are not changed by this. Pack prompts vs pack plus road users: median 919 vs 935 ms; one pack span (`road` in images 3) not repeated in the combined run; combined stays.
- **Benchmark minimum file size 10 KB** (was 50 KB; the photos are 22 to 56 KB). Photo discovery moved to `server/scripts/benchmark_photos.py` so it can be tested without loading torch.
- **Photos are not committed:** `public/demo/photos/*` is ignored except `README.md`.
- **Prerecorded clip:** a reviewer-only `POST /api/capture-sessions/prerecorded` creates a session already `paired` with transport `prerecorded` and no phone secret (no phone can use it). Its captures are `prerecorded_clip` observations. The clip is a looping muted `<video src=/demo/clip.mp4>`; availability is a HEAD request that must return `video/*` (the dev server answers a missing file with HTML and status 200). The stream pill reads **CLIP PLAYING**, never LIVE, and the `PRERECORDED DEMO CLIP` tag stays on the video. A clip session is not saved in session memory, so a reload never rejoins it as a phone.
- **`/demo` pre-flight:** PASS/FAIL words per row; "Run test inference" sends the first photo listed by `GET /api/demo/photos` through the real model (nothing is saved). The prerecorded clip row is optional. The reset checkbox now reads "Also delete my live captures" (still off by default).
- **Viewer layout:** `/command` is an 8/4 column grid. The video stage is 16:9, capped at 62vh; the AI view moved to the right column; the map and observation list sit under the video; the page scrolls inside `main`. The header title shows only "Mappa" below 1600 px wide so the tabs and pills fit at 1280.
- **Frame relay (G2) skipped:** WebRTC worked on the router in D, E2 and F; the clip is the fallback. Time-boxing rule applied.
- **Capture after a reload:** `Command` now takes the session id from the connection hook (`sessionId`), not from `created`, which stays empty after a reload.

## 2026-12-18 Block U (U1 to U3): icon library and mono font
- **Feature:** icons for the new shell and Live Capture. The founder's design uses Material Symbols from Google's CDN, which cannot load offline.
- **Options:** (a) `lucide-react`: MIT, about 1,500 icons, tree-shaken per icon, very active (weekly releases, large community), 2 px line style that matches CORE section 8, and the spec already names it for the lens icons (`Landmark`, `ShieldCheck`, `RadioTower`, `Siren`). (b) `@material-symbols/svg-400`: Apache 2.0, exact match to the design, but one SVG file per icon with no React wrapper, so we would need our own loader and the stroke weight differs from our 2 px rule. (c) Inline hand-drawn SVG: no dependency, but every icon is ours to draw and keep consistent.
- **Choice:** `lucide-react`. Equivalents: radar `Radar`, videocam `Video`, map `Map`, layers `Layers`, restart_alt `RotateCcw`, add_location_alt `MapPinPlus`.
- **Mono font:** `@fontsource/jetbrains-mono` (OFL, weight 500 only, imported locally, no Google Fonts link).
- **Routing:** the shell owns the phone connection, live vision and active domain and renders the three workspaces through a nested `Outlet`, so switching tabs never recreates them.


## 2026-12-19 Block U (U4): lenses without "Can't conclude"
- **Feature:** Domain Lenses & Ask AI screen (four lens cards, observation banner, restyled Ask card). No build-vs-adopt search: it is plain React on the existing stack.
- **Decision (founder request, 19 Dec):** the lens cards do not show what a pack cannot conclude. The U4 spec put `Can't conclude: <first item>` in each card footer; that is dropped, and the full `cannotConclude` list is not shown anywhere on the lens screen. The API field is untouched. The disclosure is now "Show details" and holds only Required inputs and Can conclude.
- **Everything else follows the spec:** each card reads only its own domain view; no invented values; the Ask card says answers are rule-built with no language model; Ask "Limitations" (from the API answer) stay.
- **Review state wording:** `dismissed` reads "Rejected", `more_info_requested` reads "Needs follow-up", `corrected` reads "Corrected" (success tone).

## 2026-12-19 Phone camera screen restyled to the founder's design
- **Feature:** the active phone view (`CaptureFlow`) now follows the founder's "Mappa Camera" mock: dark navy page, header with the stream pill, tall video card, GPS panel over the video, Pause and end buttons in a white bar. No build-vs-adopt search: markup and Tailwind only, no new dependency.
- **Left out on purpose (honesty rules):** Battery (the app does not collect it); the `Field Pixel 8` chip (the phone does not know its own model); `720p · 30 fps` (we show the real resolution the camera reports, "Sending 1280 × 720"); Flip camera (not built); "WS Relay fallback ready" and "X-Phone-Secret active" (the relay is not built and the secret is internal).
- **Added:** heading shows degrees plus a compass point (`142° SE`) or a dash; accuracy shows `±N m` or a dash. All three values come from the phone's own GPS fix.
- **Kept:** "Camera is on/paused" text, the Stream and GPS status pills, and the button names Pause, Resume, Stop, Try again, so existing behaviour tests still hold.

## 2026-12-19 Live Capture: founder overrides of the U2 spec
- **Infer frame button added** (spec said none). It analyses a frame right now (`sampleNow` on the sampler, `analyseNow` on `useLiveVision`) and lets go of a held frame so the new result shows. The loop still runs on its own; the button is disabled until a phone or clip is connected. Never more than one request in flight: a press during an analysis is ignored.
- **Class keys on boxes and strip cards** (spec said readable labels only). Boxes read `<classKey> · <score>`; strip cards are titled by the class key with `DET-n · <readable label>` under it and the model score on the right. Readable labels stay on the Save card badge, the timeline and the lenses banner. The score stays a decimal ("score 0.43"), not a percent, because it is a model score and not a probability (CORE section 2).
- **Stage chip** now reads `INF-<first 8 of the real inference id> · <ms> ms · analysed <s> s ago`. The real stream fps was already beside the stream pill (`WebRTC · N fps`).
- **Strip layout:** three cards across, rounded like the design, score on the right.

## 2026-12-19 Map & Review restyled to the founder's three-column design
- **Layout:** observations (left), "Evidence map" (middle), review panel (right, in the page, not floating). Same `?obs=` link as before.
- **From the design, built:** count ("N total"), All and Needs review filters, a Synthetic switch, lime selected card with a coloured review chip, coordinates chip for the selected observation, the evidence image with the model's box, review actions with the audit log, and a "View the four domain lenses" link (to `/command/lenses?obs=<id>`).
- **Not copied (made-up or not real data):** "Victoria Island Sector", street names, "94% conf" (a model score is not a probability), "Pending/Approved/Overridden" wording (the app says Needs review, Confirmed, Corrected, Dismissed), the map legend, "Captured by Field Pixel 8" log text, and the invented 14 total. "Map mode" shows the server's real value.
- **Kept:** the review buttons keep their current names (Confirm, Dismiss, Request more info, Correct) so the existing review tests and flow stay as they were.
- **Lens panel removed from the panel:** the panel links to the lenses screen instead of embedding one lens.

## 2026-12-19 Road-works and fibre-cut angle in the demo data and Telecom lens
- **Why:** the pitch is that road works are a main cause of fibre cuts (see `docs/pitch/telecom-problem-facts.md`). The founder asked for Map & Review and Domain Lenses to reflect it. No build-vs-adopt search: this is content in the existing pack and seed.
- **Telecom pack 1.2.0 to 1.3.0:** the `building` prompt is replaced by `road excavation` (class `road_excavation_candidate`, label "possible road excavation", match terms excavation and trench), because a pack holds at most six prompts. New relevance text says road works near a cable route are a known cause of fibre cuts, that the record is visual evidence, and that it does not show where any cable runs or whether one was damaged. New next step: check the cable route with the operator before any digging. `cannotConclude` gains "Where any cable runs" and "Whether any cable has been cut" (the lens screen does not show that list, per the 19 Dec request).
- **Seed:** D-003 changes from "drainage channel candidate" to "possible road excavation" (still confirmed, still DEMO / SYNTHETIC). The seed count stays five so the Ask tests keep their meaning. An existing database keeps its old D-003 until "Reset demo" is run.
- **No numbers in the app:** the NCC and MTN figures stay in the pitch only. The app shows no statistic.
- **Tests changed on purpose:** pack-version tests (telecom is 1.3.0), the telecom prompt order test, and a new seed, pack and label-mapping test each.

## 2026-12-19 Domain Packs & Class Rules page (U5)
- **No build-vs-adopt search:** an internal page over existing pack data, built from the repo's own UI components. Nothing to adopt.
- **Two read-only endpoints, not one:** the U5 spec named `GET /api/ask/intents`. The page also needs the road-user prompts and the thresholds, which no API exposed, so `GET /api/vision/rules` returns `{modelId, boxThreshold, textThreshold, roadUsers}` from Settings and `road_users.py`. It is not under `/api/domain-packs/` (that prefix has a `/{pack_id}` route). Both are public like the packs: each has its own small router without the reviewer guard, and tests prove `POST /api/ask` and `POST /api/vision/infer-frame` still return 403 from a LAN address.
- **One list for the examples:** `SUPPORTED_QUESTIONS` is gone. `QUESTION_EXAMPLES` in `intents.py` holds `(intent, example)` pairs; the endpoint and the "I can answer these questions" reply both read it, and a test sends every example through `detect_intent`. The Ask card's five suggestion chips in `AskMappaCard.tsx` are still a typed copy of the same sentences (left alone: "do not restyle anything else"); they are the one place the examples could drift.
- **Where the numbers come from:** pack cards from `GET /api/domain-packs` (version, prompt count), the class table from `GET /api/domain-packs/{id}`, road users and thresholds from `GET /api/vision/rules`. Frontend tests read the real pack files from `server/app/domain/packs/`, so no test types a version either.
- **Model name:** shown without the owner prefix (`grounding-dino-tiny`), as the header chip's spec does.
- **Clicking an intent:** goes to `/command/lenses` with the question in router location state, not in the address. The Ask card asks it once through its normal `ask` flow, then the lenses page clears the state, so a reload does not ask it again. If no observation is saved, the lenses page shows its empty state and the question is not asked (the Ask card needs an observation on that page).
- **Wording:** the packs page says "This pack never concludes" and never "Cannot conclude" (founder request, 19 Dec). "Pack rules" and "Back to Domain Lenses" are router links styled as secondary buttons (`LinkButton`), so they stay real links.
- **Emergency icon:** navy, same as the other three. No red, no Severity/Priority/Min Conf columns, none of the design's sample values.
- **Cleanup:** `AIViewPanel`, `CaptureDialog` and `useCaptureDialog` are deleted with their tests (they were no longer rendered). `WHOLE_FRAME` now lives in `src/features/live/captureTarget.ts`; the `CaptureDeps` type (for the save flow) now lives in `useCaptureObservation.ts`.

## 2026-12-19 End session waits for the server; old save results clear
- **Found on the real phone:** End session pressed while the API restarted looked ended on the laptop, but the server kept the session and the phone camera stayed on. And an old "Saved" banner stayed up after a later save was blocked, so it read as a new save.
- **Choice:** End session waits for the server. If the server did not answer, the session is kept with "Could not end the session: the server did not answer. Try again."; a 404 (the server no longer knows the session) still counts as ended, so the laptop can never get stuck. Picking another detection or timeline row, Infer frame, or a blocked save clears the last save result.
- **Why:** the laptop must never show a state the server does not have (CORE honesty rules). This replaces the Block D rule "stop the viewer even if the server cannot be told".

## 2026-12-19 Demo network is the founder's router, not a phone hotspot (Block H, session 1)
- **Decision (founder):** at the event the founder brings their own Wi-Fi router, the one every test so far ran on (laptop and Samsung Galaxy S20 FE on `192.168.0.x`), with its internet (WAN) cable unplugged. No phone hotspot. No build-vs-adopt search: this is a venue choice, not a feature.
- **Why:** the router is the setup that was actually tested (Blocks A2, D, E2, F), so the demo needs no network we have never seen. The risks move to the phone (Android may leave a Wi-Fi with no internet for mobile data) and to the venue radio; both are in the H1 setup and the README.
- **Docs only:** the app text "Join the Mappa hotspot, then scan with your phone camera" and the "Join the hotspot first" messages in `scripts/dev.sh` and `scripts/make_cert.sh` are code covered by tests, so they were not changed in this session (listed in the session 1 report).
- **No frame relay anywhere as a backup:** it was never built (WebRTC worked on the router). The backups are the labelled prerecorded clip, then `AI VISION OFFLINE` with seed data.
- **Demo script and the signal question:** "Can this camera determine mobile signal quality?" returns intent `signal_quality` and "No.", but that answer is built from the Telecom pack and cites no observation ids. The script therefore follows it with the chip "Which observations need review?", which does return ids.

## 2026-12-19 Showcase export script (Block H5)
- **No build-vs-adopt search:** a small script over our own database and schemas; nothing to adopt.
- **Test first:** `server/tests/test_export_showcase.py` (28 tests) was written before `server/scripts/export_showcase.py`; the first run against a stub failed every test on the missing behaviour. A mutation check (rounding switched off) failed 2 tests.
- **Shapes:** the JSON reuses `server/app/schemas.py` (`ObservationDetail`, `InferenceResult`, `Detection`, `ReviewAction`, `TelemetryPoint`, `CaptureSessionStatus`, `DomainPack`) in camelCase, and the tests validate against them. Extra key `coordinatePrecision`: `{mode: "rounded", decimals: 3}` or `{mode: "precise"}`.
- **Privacy choices:** the session record has no `deviceLabel` and no `lastTelemetry` (an exact position). `telemetryUsed` holds only the GPS points that exported observations took their position from, rounded like the observations. The raw model response is not exported. Only the detection each observation links to is exported, not other boxes on the same frame.
- **`seed` is an empty list:** seed records are never exported, because their photos may be web images the founder does not own. Block I decides how the showcase shows labelled synthetic records.
- **Evidence:** `evidenceUrl` becomes `evidence/<file>.jpg`, relative to `public/showcase/`. The `evidence/` output folder is emptied first so nothing from an earlier export stays behind. A missing evidence file (or an observation with none) fails the whole export with one message, and nothing is written.
- **Run it as** `uv run python -m scripts.export_showcase --session <id>` from `server/`. It prints the evidence files and the operator notes to check for faces, plates and personal details. Not run on real data in session 1.

## 2026-12-19 Demo records from web photos, with the real model's boxes
- **Founder decision:** the demo uses web photos, not the founder's own. Ten of the 16 photos in `public/demo/photos/` became synthetic records D-101 to D-110. Set aside: three with stock-site watermarks (Vecteezy, Alamy x2) and a news photo with a third party's credit and a child. Two more were dropped because the model's box was poor (a tiny far pole; a cable box covering half the sky).
- **How:** `scripts/analyse_demo_photos.py` runs grounding-dino-tiny once per photo with its pack's prompts plus the road users, the same resize as the live app, and stores the output with the photo's SHA-256. The seed (`app/demo_photos.py`) links each record to that inference and the best detection of the chosen class, so the drawer draws the real box. Locations are synthetic offsets around the generic Ilorin point; every record is `is_synthetic` and its note says it is a web photo.
- **Privacy:** person boxes and the lower 45 % of vehicle boxes are blurred; regions the model missed are listed by hand in `server/app/domain/demo_photos.json` after looking at every stored evidence image. A photo changed since analysis is skipped, so stale boxes can never blur the wrong place. This replaces the filename-based seed photos and their fixed `PRIVACY_BLUR_REGIONS` (tests for that path removed on purpose).
- **Placeholders:** D-001 to D-005 are used only when no photo record can be built (fresh clone, tests). The road-excavation placeholder D-003 is therefore not in the photo demo: no usable photo shows road works.
- **Risk kept by the founder:** the photos are copyrighted by their owners; the recording says they are web photos.
