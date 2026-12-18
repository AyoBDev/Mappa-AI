# Block E: Live AI loop

Hours 9.5–12. Connects the desktop video to the vision endpoint and shows real results. Read `src/features/stream/videoSource.ts` and `src/lib/schemas.ts` first; you need nothing else from earlier blocks.

## Files to create

| File | Contents |
|---|---|
| `src/features/vision/frameSampler.ts` | `createFrameSampler({ getFrameElement, intervalMs, maxSidePx, infer, onResult, onSkip, onError })` returning `{ start(), stop() }`. Each tick: if a request is in flight → `onSkip` and return; else draw the current frame to an off-screen canvas scaled so the long side = `maxSidePx`, `toBlob("image/jpeg", 0.8)`, record `frameTimestamp = new Date().toISOString()`, call `infer`. Keep the exact blob with the result (needed for capture in Block F). Pure TS, no React. |
| `src/features/vision/inferClient.ts` | `inferFrame(blob, { captureSessionId, frameTimestamp, domainPackId })` → `InferenceResult \| "busy"`; 429 → `"busy"`. |
| `src/features/vision/bboxMapping.ts` | `mapBBoxToCanvas(bbox, frameWidth, frameHeight, canvasWidth, canvasHeight)` handling letterboxing (object-fit: contain). Pure function. |
| `src/features/vision/useLiveVision.ts` | React hook: owns the sampler, active domain prompts, latest `AnalysedFrame { blob, objectUrl, result, analysedAt }`, AI status (`ready`, `busy`, `offline`, `error`, `not_configured`), last latency. Revokes old object URLs. |
| `src/features/vision/AIViewPanel.tsx` | Shows the analysed frame (not the live video) with boxes drawn on a canvas using `bboxMapping`. Caption: "Analysed 1.2 s ago · 640 ms · grounding-dino-tiny · mps". "Looking for: pothole, cracked road, …" from the active pack. Empty → "No supported detections on this analysed frame". Clicking a box selects it; "Select whole frame" option. |
| `src/features/vision/EventTimeline.tsx` | Newest first, max 50 rows in memory. Row: label, "model score 0.42", frame time, location yes/no, model, Capture action. Consecutive identical labels collapse into one row with a count. |
| `src/features/vision/AIStatusPill.tsx` | `AI READY`, `AI VISION OFFLINE` (with Retry), `INFERENCE ERROR`, `AI VISION NOT CONFIGURED`, `AI MODEL LOADING`. |

## Behaviour
- Interval from `VITE_FRAME_INTERVAL_MS` (value decided in Block A). One request in flight; no queue.
- Video keeps playing whatever the AI does. Inference errors never stop the stream.
- `/api/health` polled every 5 s for model status.
- Switching domain changes the prompts for the next tick only; existing results stay as they were.
- The AI view never draws boxes over the live video. Only over the exact frame that was analysed.

## Tests first (vitest, written before each module)
1. `bboxMapping.test.ts`: wide frame in a tall canvas and tall frame in a wide canvas (letterboxing); full-frame box maps to the content area; values outside 0..1 are rejected.
2. `frameSampler.test.ts` (fake timers, fake frame element): calls `infer` at the configured interval; skips a tick (calls `onSkip`) while a request is in flight; never queues; the blob passed to `onResult` is the exact one sent; `"busy"` counts as a skip, not an error; `stop()` stops ticks.
3. `inferClient.test.ts` (fake `fetch`): 200 → parsed `InferenceResult`; 429 → `"busy"`; invalid body → typed error.
4. `useLiveVision.test.ts`: status goes `offline` when inference fetch fails and back to `ready` on success; switching domain changes prompts for the next call only; old object URLs revoked.
5. `EventTimeline.test.tsx`: consecutive identical labels collapse with a count; max 50 rows; shows "model score", never "probability" or "confidence".
6. `AIViewPanel.test.tsx`: empty result shows "No supported detections on this analysed frame"; caption shows latency, model and device; `not_configured` shows `AI VISION NOT CONFIGURED` and no boxes; clicking a box selects that detection.

## Exit checks
- [ ] All tests above written first and passing (`npm test 2>&1 | tail -20`).
- [ ] Manual with founder: point the phone at a printed road photo; real boxes appear in the AI view within ~2 s; latency and model shown.
- [ ] Manual: stop the FastAPI server mid-stream; video continues, `AI VISION OFFLINE` shown; restart → recovers.
- [ ] `npm run typecheck`, `npm run build` pass.
