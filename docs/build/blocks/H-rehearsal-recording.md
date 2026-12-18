# Block H: Rehearsal, recording and session export

Hours 15–16.5. Mostly founder work; the agent fixes only what breaks and writes the export script.

## H1. Demo-day setup (write into the README too)
- Hotspot phone on (mobile data optional; turning it off removes a variable). Laptop and capture phone join it. Hotspot phone on a power bank.
- `./scripts/dev.sh` at least 10 minutes before. Open `/demo`; all checks pass; run one test inference to warm the model.
- Scene: indoors, point the live phone at printed A4/A3 photos of real Ilorin scenes taken safely by the founder. Say so out loud: "This is a photo I took on <street>; the AI is analysing the live camera feed of it."
- GPS indoors with no internet will be slow or absent; use manual location, which is tagged.

## H2. Script (4 minutes)
| Time | Action | Screen |
|---|---|---|
| 0:00 | Problem statement | Landing |
| 0:25 | Connect phone, scan QR | Idle QR card → LIVE |
| 0:55 | Point at print | Live video + AI view boxes + timeline |
| 1:35 | Click a box → Capture | Drawer opens, pin on map |
| 2:05 | Confirm or Correct | Review history row |
| 2:45 | Gov → Insurance → Telecom → Emergency | Lens changes, same ID, prompt list changes |
| 3:35 | Ask "Can this camera determine mobile signal quality?" | Grounded "No" with cited IDs |

Closing line: "Everything you just saw ran on this laptop and a phone hotspot, with no internet."

Backups in order: WebRTC fails → frame relay (labelled). Phone or hotspot fails → prerecorded clip (labelled; AI still live). Model fails → `AI VISION OFFLINE` shown; continue with seed data for review, lenses and Ask.

## H3. Rehearse
Run the script 3 times with internet off on all devices. After each run, note in `PROGRESS.md` what broke. Fix only those things.

Manual checks: camera denied shows instructions; GPS denied still streams; untrusted cert shows the "not secure" message; desktop refresh keeps observations and the phone reconnects; locked phone screen → not LIVE; map renders offline.

## H4. Recording (founder records; agent writes the checklist into README)
- macOS screen recording: Cmd+Shift+5 → Record Entire Screen. Record the best full run.
- Add 5 seconds of the phone in hand (filmed with another phone) so viewers can see the camera is real.
- Narration or captions: what is live (phone video, AI on the laptop, capture, review) and what is synthetic (seed records). If the clip was the source, say so.
- 3–5 minutes. Show the AI timing line on screen at least once.
- Before keeping it: no faces, number plates, house numbers, notifications or personal tabs visible. Re-record or blur.

## H5. Session export (agent, test-first)
Write `server/tests/test_export_showcase.py` before the script: coordinates rounded to 3 decimals by default and exact with `--precise-gps` (and the JSON records which); only inferences/detections linked to exported observations are included; synthetic flags are kept; only exported observations' evidence files are copied; output validates against the API schemas; an observation whose evidence file is missing fails the export with a clear error.

Then the script:
`server/scripts/export_showcase.py --session <id> [--precise-gps]`:
- Writes `public/showcase/session.json`: `{ exportedAt, sessionDate, session, observations, inferences, detections, reviewHistory, telemetryUsed, domainPacks, seed }` in the same camelCase shapes as the API (reuse `server/app/schemas.py`).
- Includes only inferences/detections linked to exported observations.
- Copies only their evidence JPEGs to `public/showcase/evidence/`.
- Rounds coordinates to 3 decimals (~100 m) unless `--precise-gps`; records which in the JSON.
- Prints a list of exported evidence files for the founder to check for faces/plates/personal details.

## Exit checks
- [ ] Three rehearsal runs logged in `PROGRESS.md`.
- [ ] Recording saved locally (founder confirms).
- [ ] Export tests written first and passing; `public/showcase/session.json` + evidence exported.
- [ ] Any bug found in rehearsal that can be reproduced without hardware has a failing test first, then the fix.
