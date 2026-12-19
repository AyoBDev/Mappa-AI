# Block E2: Reliability fixes and road-user detection

About 1 hour. Three parts, each test-first and committed on its own. Parts 1 and 2 are bugs found in the Block E manual check on 18 Dec 2026. Part 3 is a founder decision (CORE §2 rule 9).

## Part 1: dev.sh must not take Vite down when the API dies

**Symptom:** `pkill -f "uvicorn app.main:app"` stopped the API, and `scripts/dev.sh` then stopped Vite too ("A server stopped."). The laptop page and the phone lost their connection, so the `AI VISION OFFLINE` state could never be seen, and a crashed model on stage would also kill the video.

**Fix:**
- `dev.sh` supervises the API separately. If the API process exits, print `API stopped; restarting in 2 s`, restart it (same command, same env), and keep Vite running. Up to 5 restarts within 60 s, then stop trying and print a clear message, leaving Vite up.
- If Vite exits, stop everything as now.
- Ctrl+C still stops both cleanly.
- Keep the restart logic in a small function so it can be tested with stub commands.

**Tests first** (extend the existing `test_dev_script` approach with stub commands):
1. API stub exits once → it is restarted, and the Vite stub is still running.
2. API stub exits 6 times in 60 s → no more restarts, message printed, Vite stub still running.
3. Vite stub exits → both stopped.

**Manual:** with the phone live, run `pkill -f "uvicorn app.main:app"`. The laptop shows `AI VISION OFFLINE` while the video keeps playing, then returns to `AI VISION READY` after the automatic restart and model load.

## Part 2: video must recover after signalling reconnects

**Symptom:** after a full server restart, the phone (resumed from sessionStorage) and the existing laptop tab both reconnected their signalling sockets (the API log shows `role=phone` and `role=viewer` accepted), but video never came back. The phone stayed on "Reconnecting", and no inference requests were made.

**Likely cause:** each side kept its old `RTCPeerConnection` after its signalling socket reconnected, and no fresh offer/answer happened, or the viewer ignored an offer for a connection it considered already set up.

**Fix:**
- When the **phone's** signalling socket (re)opens, or it receives `peer-joined`: if its peer connection is not `connected`, close it, create a new one with the same camera track, and send a fresh offer.
- When the **viewer** receives an `offer` while it already has a peer connection, close the old one and answer on a new one (latest offer wins).
- When the viewer's socket reopens and its connection is not `connected`, it asks the server to prompt the phone: send `{type:"viewer-ready"}`. The server forwards it to the phone as `peer-joined`.
- Never stop the phone's camera track during renegotiation.

**Tests first** (fake `RTCPeerConnection` and socket, as in Block D):
1. Phone: socket reopens while disconnected → old peer connection closed, new offer sent, same track reused.
2. Phone: `peer-joined` while already connected → no new offer (no flapping).
3. Viewer: second `offer` → old connection closed, answer sent from a new one.
4. Viewer: socket reopens while not connected → sends `viewer-ready`.
5. Server: `viewer-ready` from the viewer is forwarded to the phone as `peer-joined`; never across sessions.

**Manual:** phone live → Ctrl+C `dev.sh` → start it again → within ~15 s the laptop shows `LIVE` again, with no new QR code and no page reload on either device.

Also fix while here: if the laptop page is reloaded, it has no session. That is acceptable for now. Make sure the idle card says "Reloaded? Click Connect phone and scan again. On the phone, tap Stop first." so the operator knows what to do.

## Part 3: detect people and vehicles (road users)

Founder decision: show people and vehicles as detections in every domain view. Follow CORE §2 rule 9 exactly (presence only; no identity, faces, plates or tracking; person boxes blurred in saved evidence).

**Shared prompt set** `server/app/domain/packs/road_users.json` (version 1.0.0), same format as the packs, with matchTerms:

| phrase | classKey | label | matchTerms |
|---|---|---|---|
| person | `person_present` | person | person, people, man, woman, pedestrian |
| car | `vehicle_car` | car | car |
| truck | `vehicle_truck` | truck | truck, lorry |
| bus | `vehicle_bus` | bus | bus, minibus |
| motorcycle | `vehicle_motorcycle` | motorcycle | motorcycle, motorbike |
| tricycle | `vehicle_tricycle` | tricycle (keke) | tricycle, rickshaw |

**How prompts are combined:**
- Default: one inference with the active pack's prompts followed by the road-user prompts (≤ 12 phrases). Pack prompts come first, so they win ties in label mapping.
- Before committing to that, benchmark on the same images as Block A (`server/scripts/benchmark_model.py --with-road-users`): median latency and whether pack detections that appeared before still appear. If the median goes over 2000 ms, or obvious pack detections disappear, switch to **alternating frames**: even ticks use pack prompts, odd ticks use road-user prompts. Record the numbers and the choice in `DECISIONS.md` and `PROGRESS.md`.
- The AI view's "Looking for:" line lists both sets, e.g. "Looking for: pothole, cracked road, … · Road users: person, car, truck, bus, motorcycle, tricycle".

**Domain lenses:** each of the four packs gets `relevance` entries for the road-user class keys, and `cannotConclude` additions, all bumped to version 1.2.0:
- Government: relevance "Traffic and pedestrian context near the asset." cannotConclude: traffic volume from a single frame; vehicle ownership.
- Insurance: relevance "Vehicles or people present at the location at capture time." cannotConclude: vehicle damage or liability; who was involved.
- Telecom: relevance "Context only: access or obstruction near equipment." cannotConclude: anything about network use by people present.
- Emergency: relevance "People or vehicles near a possible hazard; requires human triage." cannotConclude: number of people affected; anyone's condition; dispatch decisions.
- Every pack: cannotConclude includes "identity of any person or vehicle" and "number plates".

**Evidence blurring (Block F saves evidence; build the function now):**
- `server/app/privacy.py`: `blur_regions(image, boxes) -> Image` applies a strong Gaussian blur inside each normalised box, padded by 10 %. Pure function.
- Block F must call it on every `person_present` box before writing the evidence file and computing its SHA-256. Add that requirement to the top of `blocks/F-capture.md` under a "From E2" note.

**Ask Mappa:** the `by_category` intent gains a "people and vehicles" family. Add cases to `shared/ask_cases.json`. Answers say "detected as present", never counts of people affected.

**Tests first:**
1. Label mapping: "person" → `person_present`; "lorry" → `vehicle_truck`; "minibus" → `vehicle_bus`; "rickshaw" → `vehicle_tricycle`; a span matching both a pack prompt and a road-user prompt maps to the pack prompt.
2. Combined prompt text contains the pack phrases first, then the road-user phrases; ≤ 12 phrases.
3. (If alternating) the sampler alternates prompt sets on successive ticks; switching domain keeps the alternation.
4. Every pack loads at 1.2.0 with relevance for all six road-user class keys and the required cannotConclude items ("identity of any person or vehicle", "number plates").
5. `blur_regions`: pixels inside a padded box change; pixels well outside are untouched; boxes at the frame edge are clamped; empty list returns an identical image.
6. Ask cases for people and vehicles pass; no answer contains a number of people "affected".
7. UI: a `person` detection shows the label `person` and its model score, with nothing else attached to it (no ID, no track number).

**Manual:** point the phone at a person (with their permission) and at a vehicle or a photo of traffic. Boxes appear labelled `person`, `car` or `truck` with model scores. Note latency.

## Exit checks
- [ ] All tests above written first and passing (`uv run pytest 2>&1 | tail -20`, `npm test 2>&1 | tail -20`); typecheck and build pass.
- [ ] Benchmark result and combined-vs-alternating choice recorded.
- [ ] `blocks/F-capture.md` has the "From E2" blur requirement.
- [ ] Manual checks for parts 1, 2 and 3 done with the founder on the router (record the network).
- [ ] The Block E manual checks that were blocked are re-run: lock/unlock resume, real boxes within ~2 s, AI offline while video keeps playing.
