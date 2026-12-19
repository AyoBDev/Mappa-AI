# Manual checks still to do

Things automated tests cannot prove (real phone, real camera, real GPS, pixels). Tick each when done, and write the date and any problem beside it. Start the app with `./scripts/dev.sh`, then open `https://localhost:5173/command` on the laptop and join from the phone (QR or `https://<laptop-ip>:5173/pair`).

## Block F: capture (router, Samsung Galaxy S20 FE)

All of F1 to F6 run on `/command` (Live Capture). Saving happens in the inline **Save observation** card on the right; there is no Capture dialog any more. After a save, **Open in map** opens the drawer at `/command/map?obs=<id>`.

- [ ] **F1 Capture a live detection.** Phone LIVE, a box on the stage. Click the box (the frame holds; "Resume live analysis" lets go), or press Capture on a timeline row. The Save observation card shows the box as its badge (for example `possible pothole · 0.43`). Press Save observation. Expect: the card says "Saved <id> · Needs review" with an **Open in map** link, and the stage goes back to live. Open in map opens the drawer on the new observation.
- [ ] **F2 Map and evidence.** A pin appears at the phone's GPS position on the Evidence map. The drawer shows the evidence image, time, Location with source `gps`, Model, and Model score.
- [ ] **F3 Person blur.** Capture a frame with a person in it (a person box, not only a pothole). Open the saved evidence image in the drawer: the person is blurred, the rest of the picture is sharp. The live stage is NOT blurred (that is expected).
- [ ] **F4 No GPS path.** Stop location (or capture before the first GPS fix; the GPS pill is not GPS LOCATED and the last fix is over 30 s old). The Save observation card then shows "Manual lat (fallback)" and "Manual lon (fallback)" fields and the line "No recent GPS from the phone. Leave both empty to save without a location." Typing valid coordinates shows `MANUAL LOCATION` and the saved observation carries that tag with a pin; leaving both empty saves with no pin ("No location recorded" in the drawer). A half-filled or out-of-range pair shows an error and does not save.
- [ ] **F5 Review and persistence.** In the drawer press Confirm. Refresh the page: the observation is still there and still Confirmed, with a history row. The four domain lenses (`/command/lenses`) show the same observation ID.
- [ ] **F6 Failure.** Stop the API (not Vite) and press Save observation: the card shows "Not saved: ..." and no pin or list row appears.

## Block G: fallbacks and polish

- [ ] **G1 Clip runs offline.** Put a clip you own at `public/demo/clip.mp4`. Turn Wi-Fi off, open `/command`, press Use prerecorded clip. Expect: `PRERECORDED DEMO CLIP` on the video, the pill says CLIP PLAYING (never LIVE), boxes appear from the real model, a capture saves as a prerecorded-clip observation.
- [ ] **G2 Pre-flight.** Run `./scripts/dev.sh`, open `/demo`, press Run test inference. Expect every required row PASS, and a large phone URL.
- [ ] **G3 Live viewer with a phone.** Hold the phone sideways. The video fills the large landscape stage on Live Capture, with the detection strip under it and the session and Save observation cards in the right column. Check at 1280 and 1440 wide.
- [ ] **G4 QR from 1 m.** Scan the QR card from about a metre away.
- [ ] **G5 README.** Follow the README demo-day steps literally on a fresh terminal.

## Block U: layout and walk-through

How the 19 Dec browser checks were run: not on the default ports. The founder's own `dev.sh` servers (started 08:53, old code) held 5173 and 8000, so a second copy of the same app ran on 5273 (API on 8001, a throwaway data folder, the real model on mps) and was stopped afterwards. This laptop had no Wi-Fi address for `dev.sh` to find in the agent's sandbox, so `./scripts/dev.sh` itself was not used for these checks. **Restart your own `./scripts/dev.sh` before looking at the packs page**: the servers started at 08:53 do not have the two new endpoints.

- [x] **U5 packs page, 1440x900 (19 Dec, pass).** Four pack cards in one row (336 px each), both tables fit with no horizontal scroll, Telecom shows v1.3.0 and the others v1.2.0, Emergency icon is navy.
- [x] **U5 packs page, 1280x800 (19 Dec, pass).** Cards 296 px each in one row, tables fit, no horizontal scroll. After this check the class-key column was widened because the longest key broke mid-word; that final width was not looked at again in the browser.
- [x] **U5 intent click (19 Dec, pass).** Clicking "Which observations need review?" opened the lenses page and the Ask card answered with intent `needs_review`, four cited observation ids (D-005, D-004, D-002, D-001) and the Limitations list. The router state was cleared afterwards (`history.state` empty), so a reload does not ask again.
- [~] **Lenses page at 1440x900 (19 Dec, partly checked).** Banner and the top two lens cards are above the fold; the bottom two need a scroll. Horizontal overflow was not measured on this page.
- [x] **U-a Layout, idle (19 Dec, pass for what it covers).** `/command` with no phone: at 1280x800 no horizontal scroll, stage spans y 311 to 740, Save observation button ends at y 753; at 1440x900 stage y 311 to 800, button y 753. Not seen with a live or analysed frame, so a tall frame is still unchecked (see U-b).
- [ ] **U-b Phone/clip walk-through.** Boxes on the stage, live inset playing, select a box (frame holds), save, "Open in map" opens the drawer, switch back to Live Capture and the video still runs. Needs a phone or the clip.
- [ ] **U-c Wi-Fi off.** JetBrains Mono and icons still render. Not run: the network was not switched off.

## Earlier blocks still open

- [ ] **Sampler catch-up (step 1b).** With live video, boxes follow the scene about once a second, not every 2 s. (Unit tested, not seen on a phone.)
- [ ] **Merged spans (step 1a).** Aim at a scene that produces a merged span: the label reads `mixed: ... (unclassified)`, never a damage class.
- [ ] **E: AI VISION OFFLINE wording.** Kill the API for more than a few seconds and watch the header say AI VISION OFFLINE, then recover.
- [ ] **Hotspot (Block H).** Repeat the phone checks on the real demo hotspot: client isolation, new LAN IP, new certificate (`scripts/make_cert.sh`), page load and video.
- [ ] **D: phone stops its camera on End session** (the button on the session card; unit tested, not seen on the real phone).
- [ ] **Real demo photos.** The photos now in `public/demo/photos/` are web images for local testing (thresholds were re-checked on them in Block G, unchanged). Replace them with your own Ilorin photos, put the clip at `public/demo/clip.mp4`, and re-run `cd server && python -m scripts.benchmark_model --with-road-users`.

## Notes
Record results here, one line each (date, check id, pass or fail, what you saw).
