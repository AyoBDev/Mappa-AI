# Manual checks still to do

Things automated tests cannot prove (real phone, real camera, real GPS, pixels). Tick each when done, and write the date and any problem beside it. Start the app with `./scripts/dev.sh`, then open `https://localhost:5173/command` on the laptop and join from the phone (QR or `https://<laptop-ip>:5173/pair`).

## Block F: capture (router, Samsung Galaxy S20 FE)

- [ ] **F1 Capture a live detection.** Phone LIVE, a box on the AI view. Click the box, then Capture (AI view or a timeline row), then Save observation. Expect: dialog says "phone GPS", notice "Saved · needs review", the drawer opens on the new observation.
- [ ] **F2 Map and evidence.** A pin appears at the phone's GPS position. The drawer shows the evidence image, time, location source `gps`, model name and model score.
- [ ] **F3 Person blur.** Capture a frame with a person in it (a person box, not only a pothole). Open the saved evidence image: the person is blurred, the rest of the picture is sharp. The live AI view is NOT blurred (that is expected).
- [ ] **F4 No GPS path.** Stop location (or capture before the first GPS fix). Dialog says "No recent GPS". Pick location on map shows `MANUAL LOCATION`; "Save without location" saves with no pin.
- [ ] **F5 Review and persistence.** Confirm the observation. Refresh the page: it is still there and still Confirmed, with a history row. The four domain lenses show the same observation ID.
- [ ] **F6 Failure.** Stop the API (not Vite) and try Save: the dialog says "Not saved: ..." and no pin or list row appears.

## Earlier blocks still open

- [ ] **Sampler catch-up (step 1b).** With live video, boxes follow the scene about once a second, not every 2 s. (Unit tested, not seen on a phone.)
- [ ] **Merged spans (step 1a).** Aim at a scene that produces a merged span: the label reads `mixed: ... (unclassified)`, never a damage class.
- [ ] **E: AI VISION OFFLINE wording.** Kill the API for more than a few seconds and watch the header say AI VISION OFFLINE, then recover.
- [ ] **Hotspot (Block H).** Repeat the phone checks on the real demo hotspot: client isolation, new LAN IP, new certificate (`scripts/make_cert.sh`), page load and video.
- [ ] **D: phone stops its camera on Stop session** (unit tested, not seen on the real phone).
- [ ] **Real demo photos.** Put 6 to 10 Ilorin photos in `public/demo/photos/` and the clip at `public/demo/clip.mp4`; re-run `server/scripts/benchmark_model.py --with-road-users` and re-check thresholds.

## Notes
Record results here, one line each (date, check id, pass or fail, what you saw).
