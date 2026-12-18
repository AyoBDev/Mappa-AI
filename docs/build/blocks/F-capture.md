# Block F: Capture observation from live

> **From E2 (must do):** before an evidence frame is written to disk and its SHA-256 is computed, blur every `person_present` detection of that inference with `blur_regions(image, boxes)` from `server/app/privacy.py` (already built and tested in E2; the boxes are the inference's stored detections). The hash and the saved file are of the blurred image. The live AI view is not blurred. Add a test first: a saved evidence JPEG has changed pixels inside a `person_present` box and identical pixels outside it. Vehicles are not blurred, but no number plate is ever read or stored.

Hours 12–13.5. Turns a selected detection into a persisted, evidence-backed observation. Read `server/app/schemas.py`, `src/features/vision/useLiveVision.ts` and `src/lib/dataSource.ts` first.

## Backend: `POST /api/observations` (reviewer, multipart)
Fields: `frame` (the exact analysed JPEG), `inferenceId`, `detectionId?`, `captureSessionId`, `observedAt` (the frame timestamp), `note?`, `manualLat?`, `manualLon?`.

Steps (put the logic in `server/app/observations_service.py`, not in the route):
1. Check `inferenceId` exists and belongs to the session; if `detectionId` is given, it belongs to that inference.
2. Compute SHA-256 of the frame; save to `server/data/evidence/{sha256}.jpg`; insert `evidence_assets` (width/height via Pillow).
3. Location: telemetry point of this session with `received_at` nearest to now, within ±30 s → `location_source=gps` with its accuracy. Else if manual coordinates are given → `manual`. Else `none`. Never interpolate.
4. `class_key`/`label` from the detection (or `whole_frame` / "Whole frame" if none); `original_class_key` = same; `review_state=needs_review`; `source_type` = `live_phone` or `prerecorded_clip` from the session's transport.
5. Return `{ id, reviewState: "needs_review" }`.


## Frontend
- **Capture observation** (lime hero button) enabled when a detection or "whole frame" is selected in the AI view, and from timeline rows.
- Sends the analysed blob held by `useLiveVision` (never a new grab from the live video).
- If the device has no recent GPS, the capture dialog offers "Pick location on map" → click on `MappaMap` → `MANUAL LOCATION` tag; or "Save without location".
- On success: drawer opens on the new observation; pin appears on the map; list refreshes; toast "Saved · needs review".
- On failure: "Not saved" with the reason. Never show a pin for an unsaved observation.

## Tests first (written before the service and the UI)
pytest `test_capture.py` (fixed clock, temp evidence dir):
1. Inference from another session → 400; detection from another inference → 400; nothing written in either case (no file, no rows).
2. Telemetry within ±30 s → `location_source=gps` with that point's accuracy; nearest point chosen when several exist; only outside the window → `none`; manual coordinates with no GPS → `manual`; GPS takes priority over manual.
3. Evidence: SHA-256 stored matches the file; width/height correct; same image twice reuses the file.
4. No detection → `whole_frame`; `original_class_key` equals `class_key`; `review_state=needs_review`; `source_type` follows the session transport (`prerecorded` → `prerecorded_clip`).

vitest:
5. `captureObservation.test.ts`: sends the analysed blob from `useLiveVision`, not a new grab; sends `observedAt` = frame timestamp.
6. `CaptureDialog.test.tsx`: without recent GPS offers "Pick location on map" and "Save without location"; manual pick shows `MANUAL LOCATION`.
7. `useObservations` after capture: the new pin/list item appears only after the server confirms; on failure shows "Not saved" and adds nothing.

## Exit checks
- [ ] All tests above written first and passing (`uv run pytest`, `npm test`; tails only).
- [ ] Manual: capture a live detection; drawer shows evidence frame with the box, time, location source, model, score; refresh keeps it; review adds a history row; four lenses show the same ID.
- [ ] `npm run typecheck`, `npm run build` pass.
