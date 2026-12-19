# Block U: Command UI from the founder's design

About 2 hours. Runs after G and before H. Restyles the command centre to the founder's designs in `docs/design/live-capture.html`, `docs/design/domain-lenses.html` and `docs/design/domain-packs.html` (supplied 18 Dec 2026). **This is a UI block: no backend changes except the one read-only endpoint in U5, and no new behaviour beyond what is listed.** Every existing test of behaviour must still pass. Where a test asserted layout or wording that this block changes on purpose, update it and log why in PROGRESS.md.

Read all three design files first. Its sample values (YOLOv8, cuda:0, 42 ms, 28 fps, MAP-492, Field Pixel 8, Lagos coordinates, "Ahmadu Bello Way", OBS-1043, battery) are placeholders. **Never copy a sample value. Every number on screen comes from the app's real state, or shows "—".**

## U1. Shell: header and three workspaces

**Product name: Mappa AI** (founder decision, 18 Dec 2026). Use it in the header wordmark, the browser tab title (`Mappa AI · Live Capture` etc.) and the landing page wordmark.

The design splits the command centre into three workspaces with a pill nav. Do the same with nested routes so the map is no longer below the fold:

| Nav tab | Route | Contents |
|---|---|---|
| Live Capture | `/command` | U2 (this design) |
| Map & Review | `/command/map` | existing map + observation list + drawer, map tall (fills the viewport below the header) |
| Domain Lenses & Ask AI | `/command/lenses` | U4 (domain-lenses design) |

- The phone connection, live vision and active domain must **survive switching tabs** (they live in the shell, not in a tab). Switching to Map & Review mid-stream must not drop the video.
- Header (white card, `rounded-card`, border `line`): logo tile (navy square, lime radar icon) + "Mappa AI"; the pill nav; on the right a mono health chip and a "Reset demo" secondary button that links to `/demo` (reset itself keeps its typed confirmation there).
- Health chip text from `/api/health`, e.g. `Vision: grounding-dino-tiny (mps) | LAN 192.168.0.6 · TLS OK`. TLS OK only when `certCoversLanIp` is true, otherwise `TLS: cert does not cover LAN IP`. AI not ready → the chip says the real status (`AI VISION OFFLINE`, reason in a tooltip).
- `DEMO MODE` tag stays visible in the header whenever seed/synthetic data is shown (CORE §8).
- Saving an observation on Live Capture shows "Saved · Needs review" with an "Open in map" link to `/command/map?obs=<id>`, which opens that observation's drawer.

## U2. Live Capture (`/command`)

Grid: 8 columns left, 4 right, as in the design.

**Left card, "Live Field Stream":**
- Header row: title; a stream badge with the real transport and real measured fps (`WebRTC · 17 fps`, `PRERECORDED DEMO CLIP`, or the `STREAM OFFLINE` state); the AI and GPS status pills (CORE §8 states, still required); a domain select (`Pack: Government` etc.) bound to the same active domain as the lens tabs.
- No "Infer Frame" button: the AI runs continuously. In its place, when no stream is running, show `Connect phone` (primary) and `Use prerecorded clip` (secondary).
- **Video stage (honesty rule, CORE §3: boxes are drawn on the frame that was analysed, never on live video):**
  - The large 16:9 stage shows the **latest analysed frame** with its detection boxes. It refreshes about every 1.3 s, so it reads as live.
  - The live video is a **picture-in-picture inset** in the stage's bottom-right corner (about 28 % width), labelled `LIVE`.
  - Before the first analysed frame exists, the stage shows the live video full size with "Waiting for the first analysed frame…".
  - A small toggle swaps stage and inset (`AI frame` / `Live video`). When live video is on the stage, no boxes are drawn on it.
  - Top-left overlay chips: `SESSION <6-digit code> · <device model if known, else "phone">` and `AI · <inferenceMs> ms · analysed <age> s ago`. Never a made-up ID.
  - Boxes as in the design: selected box lime fill/stroke with lime label chip; others paper stroke with navy label chip. Keep CORE §8's 1 px navy outer stroke so lime boxes read on bright frames. Labels are the app's honest labels (`possible pothole · 0.43`, `road (unclassified) · 0.44`, `mixed: … (unclassified)`, `person · 0.78`), never class keys like `road_pothole`.
- **Detection strip** under the stage: one card per detection on the analysed frame, sorted by score, max 6 visible plus "+N more". Card: label, `DET-<n> · score 0.43`, and `Selected for evidence` on the selected one. No invented descriptions ("Overhead span"). Clicking a card or a box selects it. A "Whole frame" card is always first.
- Below the card: the event timeline, collapsed to the last 5 rows with "Show all".

**Right column:**
- **Capture Session card:** `Code 123456 · Expires 16:48` (from the pairing session; omit Expires once paired), `End session` (error-soft pill, calls the existing stop). Two mist tiles: `GPS fix` (lat, lon to 5 dp, or `No GPS fix`) and `Accuracy / heading` (`±8 m · 142°`, or `—`). Footer: device model if the phone sent one, otherwise "Phone"; connection state. **No battery** (the app does not collect it). No phone → the card shows how to connect.
- **Save Observation card:** replaces the capture dialog with this inline card. Badge shows the selected detection (`possible pothole · 0.43`) or `Whole frame`. Field note (optional, empty, placeholder "What did you see?"), Manual lat/lon (shown only when there is no GPS fix within 30 s; prefilled empty), frame timestamp, `Save observation` primary button. Same request and validation as the existing capture flow; reuse `useCaptureObservation`. Disabled with the reason shown when there is no analysed frame.
- Success: success-soft banner `Saved D-00X · Needs review` + `Open in map`. Failure: error-soft banner with the server's reason; the form keeps its values.

## U4. Domain Lenses & Ask AI (`/command/lenses`)

Grid: 8 columns left, 4 right, as in the design. It shows **one observation** through all four lenses at once: `/command/lenses?obs=<id>`; with no `obs`, the most recent observation, and an observation picker (select) above the banner. No observations → an empty state linking to Live Capture.

**Honesty first.** The design's lens texts would break CORE §2 rule 10 and rule 1: "Priority P1", "SLA 48 hrs", ">15 cm depth", "Risk Index 7.8 / 10", "flood score", "1.4 m from fiber corridor", "Metro Ring B", "Severity", "Alert: Active", "recommend cone perimeter". **None of these may appear.** Every lens card is filled only from that domain's `GET /api/observations/{id}/domain-view` response (the existing endpoint; fetch all four).

**Observation banner** (white card): evidence thumbnail with a lime chip `<label> · <score>` (the app's honest label, never a class key); mono line `D-001 · inference <short id>` (real ids, or omit the inference id if there is none); review status chip using the real state: `Needs review` (mist), `Confirmed` (success-soft), `Rejected` (error-soft), `Needs follow-up` (warning-soft); `DEMO / SYNTHETIC` and `MANUAL LOCATION` tags where they apply. Title "Same evidence, four lenses". Sub-line: "Each lens reads the same stored observation. Nothing here changes it." Do not show the raw API path to the audience.

**Four lens cards** (2×2). The active domain's card is the lime hero card (`border-navy`), the other three white. Clicking a card makes it the active domain (shared with Live Capture's pack select). Each card, from its domain view:
- Header: domain pill + the domain's line icon (lucide: Government `Landmark`, Insurance `ShieldCheck`, Telecom `RadioTower`, Emergency `Siren`; all navy, 2 px; **no red icon or red pill for Emergency**, it uses the same pill style as the others).
- Title: `workflowItem` (e.g. "Road maintenance work item").
- Body: `relevance`.
- "Next steps for a person": `workflowActions` as a short list (max 3, then "+N more").
- Footer, mono, divided by a `line` rule: `Pack <packVersion>` left; right `Can't conclude: <first cannotConclude item>` with the full list in a disclosure ("Show limits"). The full `canConclude` / `cannotConclude` / `requiredInputs` lists open in that same disclosure.
- A rejected observation shows every lens dimmed with "Rejected by reviewer: lenses shown for the record only."

**Ask Mappa card** (right column):
- Title "Ask Mappa AI" (founder decision, 18 Dec 2026: the product name is **Mappa AI**). Because the answers are rule-based (CORE §3), the caption must say how they are made: "Answers are built by rules from this session's stored records. No language model." No `POST /api/ask` chip.
- Input with a search icon, pill-shaped, empty with placeholder "Ask about this observation or session"; `Ask` primary button. The existing suggested-question chips stay, above the input.
- Sends the selected observation id as `selectedObservationId` and the active domain as `domainPackId` (existing API).
- Answer block (no card inside the card: use a `line` divider above it): mono intent chip `Intent: <intent>` and `Pack: <domain>`; the `answer` text; citation chips for every id in `observationIds` (each a link to `/command/map?obs=<id>`) and `inferenceIds` (plain); a "Limitations" list from `limitations`, with an info icon in navy (no warning colour). Never an answer without its citations when the API gave some.
- Errors: "Ask Mappa could not answer: <reason>." Empty answers are shown as the API returns them, never padded.

## U5. Domain Packs & Class Rules (`/command/lenses/packs`)

A sub-page of the Domain Lenses workspace (the nav keeps "Domain Lenses & Ask AI" current). Reached by a "Pack rules" secondary button on the lenses page; the page has "Back to Domain Lenses". It explains, to a judge, exactly what each pack tells the model to look for and what it will never claim. Data from the existing `GET /api/domain-packs` and `GET /api/domain-packs/{id}`, plus two read-only endpoints added in this block: `GET /api/ask/intents` and `GET /api/vision/rules` (road users and thresholds; see DECISIONS.md, 19 Dec).

**Honesty first.** The design's sample content cannot be shown: there is no per-class minimum confidence (thresholds are global), no severity or priority (CORE §2 rule 10), no SLA or dispatch codes, and the intents `dispatch_triage`, `sla_summary`, `corridor_cluster` do not exist. The Severity column, the Priority/Urgent pills and the red Emergency icon are dropped.

**Title row:** headline "Domain packs and class rules"; caption "What each pack asks the model to look for, and what it never concludes." No API paths on screen. "Back to Domain Lenses" on the right.

**Four pack cards** (4 across): the active domain's card is lime with an `Active pack` navy pill; others white with `Available`. Each card: name, the domain's lucide icon (same as U4, navy), mono `v<version> · <promptCount> prompts`. Clicking a card sets the active domain everywhere (shared with Live Capture and the lenses).

**Class rules table** (8 columns, white card): heading `<Pack name>: what the model looks for`; mono chip `v<version>`. Columns:
| Looks for (prompt) | Shown as | Matches words | Class key |
|---|---|---|---|
| `phrase` | `label` (lime label chip, the same chip as on the video stage) | `matchTerms` joined | `classKey` (mono, slate) |
Then a second, smaller table "Road users (every pack)" with the six road-user prompts, same columns. Under both, one mono line with the real thresholds from `/api/health` or config: `Thresholds for every class: box ≥ 0.30 · text ≥ 0.25 · model grounding-dino-tiny`. A last note: "Anything the model returns that matches no prompt is shown as \"<words> (unclassified)\", and a mix of prompts as \"mixed: … (unclassified)\". It is never upgraded to a class."

**Right card, "Ask Mappa AI rules":**
- Body: "Answers are built by rules from this session's stored records. No language model. Every answer cites the observation ids it used and lists its limits."
- "Questions it understands": the real intents with one example each, from a new read-only endpoint `GET /api/ask/intents` returning `[{intent, example}]` built from `app/ask/intents.py` (`session_summary`, `needs_review`, `by_category`, `insurer_needs`, `signal_quality`; not `unknown`). Test-first in pytest. Show the example question as the chip text with the intent name in mono below it; clicking one goes to the lenses page and asks it.
- "This pack never concludes": the pack's `cannotConclude` list (divider above it, no nested card), then `requiredInputs` under "A person must supply".

## U3. Design system changes

- **Colours:** the founder's design adds `success`, `success-soft`, `warning`, `warning-soft`, `error`, `error-soft`. Add them to `src/styles/tokens.css` with the design's hex values. Use them only for save success/failure banners and the End session button. Status pills keep CORE §8's navy/lime/paper states. Update CORE §8 to say so (founder decision).
- **Radii/spacing/type:** match the design's tokens (card 26 px, sm 16 px, pill). Map the design's type scale onto the existing `type-*` utilities where they already match; add only what is missing.
- **Mono font:** the design uses JetBrains Mono. Install `@fontsource/jetbrains-mono` (500 weight), import locally. No Google Fonts links: the demo runs offline.
- **Icons:** the design uses Material Symbols from Google's CDN, which will not load offline. Use `lucide-react` (MIT, tree-shaken, offline) with these equivalents: radar → `Radar`, videocam → `Video`, map → `Map`, layers → `Layers`, restart_alt → `RotateCcw`, add_location_alt → `MapPinPlus`. 2 px stroke, navy (CORE §8). Before installing, follow the global research rule: record lucide-react vs `@material-symbols/svg-400` vs inline SVG in DECISIONS.md, one short entry.
- **No cards inside cards.** The design nests bordered tiles inside cards (the detection strip inside the stream card, the GPS tiles inside the session card). Build them flat: detection items are rows or chips separated by `line` dividers and spacing, not bordered cards; the GPS and accuracy values are label/value pairs separated by a divider. The selected detection keeps its lime fill.
- The design's `max-w-[1440px]` centred container, `px-space-6`, `gap-space-6` apply to all three workspaces.

## Tests first

1. Shell: the three nav tabs render with the right `aria-current`; navigating between them keeps one phone connection and one vision loop (spy on the fake video source and sampler: created once).
2. Health chip: ready → model name and device from health; `certCoversLanIp: false` → the cert warning text; vision error → `AI VISION OFFLINE`.
3. Stage: with an analysed frame, the stage image is the analysed frame and boxes are drawn on it; the live video is in the inset with `LIVE`. Toggle → live video on stage and **no boxes rendered**. No analysed frame yet → live video on stage + waiting text.
4. Overlay chips use real values only: code from the session, `inferenceMs` from the result; the strings `YOLO`, `cuda`, `MAP-492`, `Pixel 8`, `battery` never appear (assert on the rendered text of the whole page).
5. Detection strip: sorted by score; selecting a card selects the box and vice versa; "Whole frame" first; > 6 detections → "+N more".
6. Save Observation card: badge follows the selection; manual lat/lon only without a recent GPS fix; success banner with the observation id and a link to `/command/map?obs=<id>`; server error → error banner, inputs keep their values.
7. `/command/map?obs=<id>` opens that observation's drawer.
8. Capture Session card: shows `No GPS fix` without telemetry, formatted lat/lon with it, no battery text ever; `End session` calls stop.
9. Domain select and lens tabs share one active domain.
10. Lenses page: four cards rendered from four domain-view responses (fake data source); the active domain's card is the hero; clicking another card changes the active domain everywhere; card text equals the API's `workflowItem`/`relevance`/`workflowActions`; limits disclosure shows `canConclude`/`cannotConclude`/`requiredInputs`.
11. Lenses honesty: outside the "can't conclude" lists (where packs legitimately name limits such as "Severity" or "Dispatch decisions"), the rendered page never contains `Risk Index`, `risk score`, `SLA`, `Priority P`, `Severity:`, `Alert: Active`, `cm depth`, `/api/`; Ask's caption says the answers are rule-based; a rejected observation dims all lenses with the record-only note.
12. Ask card: sends `selectedObservationId` and `domainPackId`; renders intent, answer, observation citation links and limitations; an error shows the reason.
13. `/command/lenses` with no observations shows the empty state; with no `obs` it picks the most recent.
14. Packs page: four pack cards from `GET /api/domain-packs` with real version and prompt count; the active one is lime; clicking another changes the active domain everywhere; the class table rows equal the pack's prompts (phrase, label, matchTerms, classKey) plus the six road users; the thresholds line uses real values.
15. Packs honesty: the page never contains `Severity`, `Priority`, `Urgent`, `SLA`, `Min Conf`, `dispatch_triage`, `sla_summary`, `corridor_cluster`, `/api/` (outside the pack's own `cannotConclude` text).
16. `GET /api/ask/intents` (pytest, first): returns the five supported intents with an example each, never `unknown`; the frontend lists them and clicking one asks that question on the lenses page.
17. No external URLs: a test that scans built `dist/` (or the source) for `fonts.googleapis`, `cdn.tailwindcss`, `googleusercontent` fails if any is present.

## Manual
- `/command/lenses/packs` at 1440×900: four pack cards in one row; the table fits without horizontal scroll.
- `/command/lenses` at 1440×900: the banner and all four lens cards fit; Ask answers a suggested question with citations.
- `/command` at 1440×900 and 1280×800: the stage, right column and Save card fit without horizontal scroll; the stage is above the fold.
- With the phone (router Wi-Fi) or the clip: boxes on the stage, live inset playing, select a box, save, "Open in map" lands on the drawer, switch back to Live Capture and the video is still running.
- Wi-Fi off: fonts and icons still render.

## Exit checks
- [ ] Tests above written first and passing; all earlier tests pass (`npm test 2>&1 | tail -20`, `uv run pytest 2>&1 | tail -20`); typecheck and build pass.
- [ ] No sample value from either design appears in the app, and none of the forbidden lens phrases.
- [ ] CORE §8 updated for the semantic colours; DECISIONS.md has the icon library entry.
- [ ] Manual checks done or added to MANUAL-CHECKS.md as open, with the reason.
