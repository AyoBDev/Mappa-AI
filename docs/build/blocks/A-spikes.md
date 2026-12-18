# Block A: Spikes (model speed + phone network)

Hours 0–2. No internet needed. Two throwaway experiments that decide the rest of the build. Keep spike code in `spikes/` (committed, but not imported by the app).

**TDD exemption:** spikes are throwaway experiments, so they are not test-driven. Nothing from `spikes/` may be copied into the app without being rebuilt test-first in its own block.

## A1. Model benchmark

Create `server/scripts/benchmark_model.py`:
- Loads `IDEA-Research/grounding-dino-tiny` with `AutoProcessor` + `AutoModelForZeroShotObjectDetection`, moves it to `mps` (then repeats on `cpu`).
- Runs 10 images (founder photos in `public/demo/photos/` if present; otherwise any local JPEGs, noted as such) resized so the long side is 640 px.
- Prompt text: `"pothole. cracked road. standing water. drainage channel. street light. traffic sign."` (lowercase, `". "`-joined, trailing `.`).
- Uses `processor.post_process_grounded_object_detection(...)`. Its argument names differ by `transformers` version (`box_threshold` vs `threshold`): check the installed signature with `inspect.signature` and use the right one.
- First run is warm-up and is excluded. Prints median and p90 ms per device, and the detections per image (label, score).
- If any op is unsupported on MPS, set `PYTORCH_ENABLE_MPS_FALLBACK=1` and note it.

Decision rule:
- Median on mps ≤ 2500 ms → use grounding-dino-tiny on mps.
- Otherwise repeat with `google/owlvit-base-patch32`. If that is ≤ 2500 ms, use OWL-ViT.
- Otherwise use the faster one and set `VITE_FRAME_INTERVAL_MS` to 2000–3000. The UI will show the real latency.
- Also note threshold observations: at 0.30 / 0.25, are there obvious false positives or misses on the real photos? Pick starting thresholds.

## A2. Phone network spike (needs the founder, the capture phone and the hotspot)

1. `scripts/make_cert.sh`: detects the LAN IP (`ipconfig getifaddr en0`, fall back to `en1`), runs `mkcert -cert-file certs/cert.pem -key-file certs/key.pem localhost 127.0.0.1 ::1 <LAN-IP>`.
2. A throwaway page `spikes/webrtc.html` + tiny Python WebSocket relay `spikes/signal.py` (or a temporary route), served by Vite with `server.https` from `certs/` and `server.host: "0.0.0.0"`:
   - Phone page: `getUserMedia({ audio:false, video:{ facingMode:{ ideal:"environment" } } })`, creates `RTCPeerConnection({ iceServers: [] })`, `addTransceiver(track, {direction:"sendonly"})`, sends offer via WS.
   - Laptop page: answers, shows the remote video.
3. Founder steps: laptop and capture phone join the hotspot; trust the mkcert root CA on the phone (iPhone: AirDrop `$(mkcert -CAROOT)/rootCA.pem`, install profile, Settings › General › About › Certificate Trust Settings › enable; Android: Settings › Security › Encryption & credentials › Install a certificate › CA certificate). Open `https://<LAN-IP>:5173/spikes/webrtc.html` on the phone.
4. Record: phone model + OS + browser, hotspot device, whether the page loaded (client isolation check), whether the camera opened (secure context), whether video arrived, rough latency.

Decision rule:
- Video arrives → transport = WebRTC (Block D builds §4 of `D-pairing-video.md`).
- Page loads, camera opens, video never connects → transport = frame relay (Block D builds the relay as primary).
- Page does not load → hotspot isolates clients; try another hotspot device. Record which works.
- Camera does not open even with the cert trusted → try `@vitejs/plugin-basic-ssl` click-through; record the result.

## Exit checks
- [ ] `DECISIONS.md` has: chosen model + device + median/p90 ms, thresholds, chosen transport, phone/hotspot details.
- [ ] `PROGRESS.md` updated with both decisions in one line each, so later blocks do not need to read spike output.
- [ ] Spike code committed under `spikes/`; nothing in `src/` or `server/app/` depends on it.

## Do not
- Do not build the real app in this block.
- If the founder is not available for A2, do A1, write the A2 steps into `PROGRESS.md` as a founder task, assume WebRTC, and continue to Block B. Block D must then start with A2.
