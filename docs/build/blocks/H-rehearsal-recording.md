# Block H: Rehearsal, recording and session export

Hours 15–16.5. Mostly founder work; the agent fixes only what breaks and writes the export script.

**Two sessions.** Session 1 (19 Dec 2026, no phone needed): docs switched from a phone hotspot to the founder's router, H1 and H2 rewritten, H4 checklist in the README, H5 export script written test-first. Session 2 (with the founder): the rehearsal runs on the router with the WAN cable unplugged, the re-checks in `MANUAL-CHECKS.md`, the recording, and the real export of the session.

**Network (founder decision, 19 Dec 2026):** at the event the founder brings their own Wi-Fi router, the one every test so far ran on (laptop and Samsung Galaxy S20 FE on `192.168.0.x`). There is no phone hotspot. The router runs with its internet (WAN) cable unplugged.

## H1. Demo-day setup (written into the README too)

**Power.** The router runs from its own adapter plus an extension lead. Check there is a socket near the table before setting up.

**Internet off.** Unplug the router's WAN cable. The router still gives out Wi-Fi addresses (DHCP) with no internet. Mappa needs none.

**The phone (Samsung Galaxy S20 FE).**
- Turn mobile data off.
- When Android says the Wi-Fi has no internet, choose to stay connected.
- Turn off the Samsung setting that switches to mobile data automatically (in the Wi-Fi settings, look for "Switch to mobile data" or "Intelligent Wi-Fi"; the exact menu varies by One UI version). If it is on, the phone silently leaves the router and cannot reach the laptop.

**The laptop.** Join the router only, and stop it auto-joining the venue Wi-Fi (untick "Auto-Join" for the venue network, or forget it).

**IP and certificate.** `./scripts/dev.sh` regenerates the certificate if the router gives the laptop a new address. The phone already trusts the mkcert root CA, so it does not need trusting again. Optionally the founder reserves the laptop's address in the router's admin page (DHCP reservation) so it never changes. The agent never logs in to the router.

**Busy venue radio.** Use the router's 5 GHz network if it has one, and keep the phone within a few metres.

**Warm-up.** `./scripts/dev.sh` at least 10 minutes before. Open `/demo`: every required row PASS (pre-flight). Run one test inference to warm the model.

**Rehearse at home like the venue.** Unplugging the router's WAN cable is the real test, not just turning the laptop's Wi-Fi off: only the cable proves nothing in the app was quietly using the internet.

**Scene.** Indoors, point the live phone at printed A4/A3 copies of the demo photos (web images, founder decision 19 Dec 2026). Say so out loud: "This is a web photo of a Nigerian street; the AI is analysing the live camera feed of it.". GPS indoors with no internet is slow or absent; use the manual location fields, which are labelled `MANUAL LOCATION`.

## H2. Demo script (about 4 minutes)

Screens are the real ones in `src/pages/command/`. Before starting: press **Reset demo data** on `/demo` (type the confirmation, and tick "Also delete my live captures" so no rehearsal capture is left), so the five `DEMO / SYNTHETIC` records are fresh.

| Time | Action | Screen |
|---|---|---|
| 0:00 | Problem statement: road works cut fibre, and nobody has evidence on a map when it happens | Landing (`/`) |
| 0:25 | Open `/command`, press **Connect phone**, scan the QR with the phone, hold it sideways | Live Capture: QR card, then pill `LIVE` |
| 0:55 | Point the phone at a printed photo | Live Capture: stage with real boxes, detection strip under it, model, device and inference ms shown |
| 1:35 | Click a box (the frame holds), type a short field note, press **Save observation**, then **Open in map** | Save observation card says "Saved <id> · Needs review"; Map & Review opens the drawer at `/command/map?obs=<id>` with the evidence image and a pin |
| 2:05 | In the drawer press **Confirm** (or **Correct**) | Review history row; state Confirmed |
| 2:45 | Open Domain Lenses & Ask AI (`/command/lenses`) and read the four lens cards for this one observation: Government, Insurance, Telecom, Emergency (press **Pack rules** if asked what the packs hold) | Same observation ID on all four cards; what each lens would ask, and what it never concludes |
| 3:35 | In the Ask Mappa AI card type "Can this camera determine mobile signal quality?" and press **Ask** | Intent `signal_quality`. Answer starts "No. Mappa looks at camera frames only and cannot tell signal quality", grounded in the Telecom pack's cannot-conclude list; Limitations shown |
| 3:50 | Press the chip "Which observations need review?" | Cited observation ids (the one just saved plus the D-00x seed records) |

The signal question was checked on 19 Dec 2026 against the real route: intent `signal_quality`, answer "No." and no cited ids, because that answer is built from the Telecom pack and not from stored records. So the cited ids come from the follow-up question, which returns ids.

Closing line: "Everything you just saw ran on this laptop and my own Wi-Fi router with its internet cable unplugged: no internet at all."

**Backups, in order.**
1. The phone or the router fails: press **Use prerecorded clip**. The video is labelled `PRERECORDED DEMO CLIP` and the pill never says `LIVE`. The AI still runs live on the clip. This needs `public/demo/clip.mp4` (a founder task, see H4).
2. The model fails: the header shows `AI VISION OFFLINE`. Say so, and continue on the seed data for Map & Review, the four lenses and Ask.

There is no frame relay; it was never built and is not a backup.

## H3. Rehearse (session 2, with the founder)
Run the script 3 times on the router with its WAN cable unplugged and the phone set up as in H1. After each run, note in `PROGRESS.md` what broke. Fix only those things.

Manual checks: camera denied shows instructions; GPS denied still streams; untrusted cert shows the "not secure" message; desktop refresh keeps observations and the phone reconnects; locked phone screen → not LIVE; map renders offline. Plus the router-at-the-venue re-checks in `MANUAL-CHECKS.md`: a new laptop address and a regenerated certificate, the phone staying on the router with no internet, video quality on a busy venue radio, F4 half-typed coordinates right after a save, and End session while the API restarts.

## H4. Recording checklist (founder records; agent wrote the checklist into the README)
- macOS screen recording: Cmd+Shift+5 → Record Entire Screen. Record the best full run.
- Add 5 seconds of the phone in hand (filmed with another phone) so viewers can see the camera is real.
- Narration or captions: what is live (phone video, AI on the laptop, capture, review) and what is synthetic (seed records). If the clip was the source, say so.
- 3–5 minutes. Show the AI timing line on screen at least once.
- Before keeping it: no faces, number plates, house numbers, notifications or personal tabs visible. Re-record or blur.
- **The demo photos are web images** (founder decision, 19 Dec 2026). Say so on the recording. Never show the four set aside in `public/demo/photos/not-for-demo/` (stock watermarks, a third party's credit, a child). Press Reset demo data on `/demo` before recording (tick "Also delete my live captures").
- The demo records' evidence blurs every person box and the lower part of every vehicle box the model found, plus hand-placed regions in `server/app/domain/demo_photos.json` for people and plates it missed. A photo that changes after analysis is never used. Look at each record's evidence before recording.
- `public/demo/clip.mp4` does not exist yet. Recording the founder's own clip is a founder task before session 2, and the clip backup only works once it exists.

## H5. Session export (agent, test-first; written in session 1, run in session 2)
`server/tests/test_export_showcase.py` was written before the script: coordinates rounded to 3 decimals by default and exact with `--precise-gps` (and the JSON records which); only the given session's observations and their inferences, detections, evidence and review history are included; synthetic flags are kept; only exported observations' evidence files are copied; output validates against the API schemas; an observation whose evidence file is missing fails the export with a clear error.

The script, run from `server/`: `uv run python -m scripts.export_showcase --session <id> [--precise-gps]` (file: `server/scripts/export_showcase.py`):
- Writes `public/showcase/session.json`: `{ exportedAt, sessionDate, session, observations, inferences, detections, reviewHistory, telemetryUsed, domainPacks, seed }` in the same camelCase shapes as the API (reuses `server/app/schemas.py`).
- Includes only inferences/detections linked to exported observations.
- Copies only their evidence JPEGs to `public/showcase/evidence/`.
- Rounds coordinates to 3 decimals (~100 m) unless `--precise-gps`; records which in the JSON.
- Prints a list of exported evidence files for the founder to check for faces, plates and personal details.
- Not run on real data in session 1, and `public/showcase/` is not in git. The real export happens after the rehearsal, in session 2.

## Exit checks
- [ ] Three rehearsal runs logged in `PROGRESS.md` (session 2).
- [ ] Recording saved locally (founder confirms) (session 2).
- [x] Export tests written first and passing (session 1).
- [ ] `public/showcase/session.json` + evidence exported from the real session (session 2).
- [ ] Any bug found in rehearsal that can be reproduced without hardware has a failing test first, then the fix.
