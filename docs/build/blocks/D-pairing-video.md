# Block D: Pairing, phone page and video

Hours 6–9.5. Needs the founder with the capture phone and hotspot for the final check. Check `PROGRESS.md` for the transport decided in Block A (WebRTC or frame relay). If Block A2 was skipped, run it first.

## D1. Dev script
`scripts/dev.sh`:
1. Detect LAN IP (`ipconfig getifaddr en0`, else `en1`). If none, print "Join the hotspot first" and exit.
2. If `certs/cert.pem` does not cover the IP (check with `openssl x509 -noout -ext subjectAltName`), run `scripts/make_cert.sh`.
3. Export `PUBLIC_APP_URL=https://<IP>:5173`.
4. Start FastAPI (`uv run uvicorn app.main:app --host 127.0.0.1 --port 8000`, cwd `server/`) and Vite; logs to `/tmp/mappa-*.log`.
5. Print the phone URL in large text and the `/demo` URL. Ctrl+C stops both.

## D2. Pairing (backend: `server/app/routes/sessions.py`)
- `POST /api/capture-sessions` (reviewer): token `secrets.token_urlsafe(24)`, 6-digit code; store SHA-256 hashes only; expiry `PAIRING_TTL_MINUTES`. Return `{ sessionId, pairingUrl: PUBLIC_APP_URL + "/capture/" + token, pairingCode, expiresAt }`.
- `POST /api/capture-sessions/pair` (phone): by token or code; checks hash, expiry, not used; marks used; status `paired`; returns `{ sessionId, phoneSecret }` (hash stored). Wrong code → increment `failed_pair_attempts`; at 5 → status `failed`. Expired or reused → 410 with message "This link has expired. Ask for a new code."
- `GET /api/capture-sessions/{id}` (reviewer): status, transport, last telemetry.
- `POST /api/capture-sessions/{id}/end` (reviewer): status `ended`, send `{type:"bye"}` on open sockets and close them.

## D3. Phone capture page (`src/pages/Capture.tsx`, `src/features/pairing/`, `src/features/stream/phone/`)
- Mobile-first, brand styled. "Join Mappa session?" with privacy note: camera only, no audio, location for the map, video is not recorded.
- If `!window.isSecureContext || !navigator.mediaDevices`: show "This page is not secure, so the camera cannot open. Trust the laptop certificate (see setup)." Do not show a broken camera.
- **Join** tap → pair → `getUserMedia({ audio:false, video:{ facingMode:{ ideal:"environment" }, width:{ ideal:1280 }, height:{ ideal:720 }, frameRate:{ ideal:20, max:24 } } })`. Show negotiated resolution.
- Preview `<video playsinline muted autoplay>`. "Camera is on" indicator while sending.
- Stream pill: Connecting / Live / Reconnecting / Stopped (from `RTCPeerConnection.connectionState`, or relay socket state).
- GPS pill: Acquiring / Located / Low accuracy (> 50 m) / Unavailable; lat/lon/accuracy small. GPS is independent of camera.
- Pause/Resume (`track.enabled`), Stop.
- Wake Lock (`navigator.wakeLock.request("screen")`) while live if supported; re-request on `visibilitychange`.
- Camera denied → instructions for iOS (Settings › Safari › Camera) and Chrome site settings.
- `src/pages/Pair.tsx`: 6-digit code entry → same flow.

## D4. Telemetry
- `watchPosition({ enableHighAccuracy: true })`; send at most every 5 s, or sooner if moved > 10 m, to `POST /api/capture-sessions/{id}/telemetry` with header `X-Phone-Secret`. Body `{ capturedAt, latitude, longitude, accuracyM, headingDeg? }`.
- Server stores `received_at` too; 403 on wrong secret or ended session. Never invent points.
- Indoors with no internet, fixes may be slow or absent. Show that honestly.

## D5. Signalling + WebRTC (if transport = WebRTC)
Backend `server/app/signalling.py` + `routes/signalling.py`:
- `WS /api/signal/{id}?role=phone|viewer`. Phone's first message must be `{type:"auth", phoneSecret}` (close with 4401 otherwise). Viewer socket uses the reviewer guard (check the right-most `X-Forwarded-For` on the WS handshake).
- In-memory hub: at most one phone and one viewer per session; a new socket for a role replaces the old one. Forward `offer`, `answer`, `candidate`, `bye` unchanged to the other peer. When both are present, send `{type:"peer-joined"}` to the phone.

Frontend `src/features/stream/`:
- `videoSource.ts`: `interface VideoSource { kind: "webrtc"|"relay"|"prerecorded"; status: StreamStatus; getFrameElement(): HTMLVideoElement | HTMLCanvasElement | null; start(): Promise<void>; stop(): void; onStatusChange(cb): () => void }`.
- `phonePublisher.ts`: offerer, `pc.addTransceiver(track, { direction: "sendonly" })`, `iceServers` from `VITE_STUN_URLS` (empty by default), cap `encodings[0].maxBitrate = 2_500_000`. On `peer-joined` → new offer. On `connectionState === "failed"` → re-offer with `iceRestart: true`, max 3 tries, then "Connection failed, try the fallback".
- `webrtcViewerSource.ts` (implements `VideoSource`): answers, attaches remote stream to `<video playsinline muted autoplay>`.
- `useFrameFreshness(element)`: `requestVideoFrameCallback` (canvas: last draw time); `LIVE` only if last frame < 2 s ago.

## D5-alt. Frame relay (if transport = relay, or as fallback later in Block G)
- Phone: draw the camera to a canvas at 6–8 fps, 960 px wide, JPEG 0.6, send binary on `WS /api/relay/{id}/publish` (first message: auth).
- Server keeps only the latest frame per session; pushes to `WS /api/relay/{id}/view` (reviewer).
- `relayViewerSource.ts` implements `VideoSource` with a canvas. Label `DEMO FALLBACK: FRAME RELAY` while active.

## D6. Desktop wiring
- **Connect phone** → create session → idle card: large QR (`qrcode.react`), "Join the Mappa hotspot, then scan with your phone camera", 6-digit code, URL in small text, expiry countdown.
- Poll `GET /api/capture-sessions/{id}` every 2 s; when `paired`, start the viewer `VideoSource`.
- Video panel: source label, resolution, `LIVE`/`CONNECTING`/`STREAM OFFLINE` pill, **Stop session**.
- Device card: device label, camera state, GPS state, lat/lon, accuracy, last telemetry time, session duration, transport.
- Map: phone position as a navy dot with accuracy circle (`devicePosition` prop).

## Exit checks
- [ ] pytest: token works once; reuse → 410; expired → 410; 6th wrong code → `failed`; telemetry wrong secret → 403; after end → 403; signal phone socket without auth closed; viewer socket from a LAN address rejected; messages never cross sessions.
- [ ] Manual with founder, internet off: phone scans QR on the hotspot, video appears on the laptop, `LIVE` shown; locking the phone screen turns it to reconnecting/offline within a few seconds; Stop session ends it on both sides.
- [ ] `npm run typecheck`, `npm run build`, `uv run pytest` pass.
