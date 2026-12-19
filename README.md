# Mappa

Mappa turns a phone camera into evidence-backed observations on a map. A phone streams live video to a laptop, an open-vocabulary vision model analyses sampled frames, the operator saves one frame as an observation, a human reviews it, and the same observation is then read through four lenses: Government, Insurance, Telecom and Emergency.

Everything runs on the laptop (web app, API, AI model, map tiles, video). The laptop and the capture phone join one Wi-Fi router. At the demo the router runs with its internet (WAN) cable unplugged, so no internet is needed at demo time, only for the one-time setup.

## What it does

1. **Pair a phone.** The laptop shows a QR code; the phone opens it and starts its rear camera (no audio) and GPS.
2. **Live video.** Video travels phone to laptop over WebRTC, peer to peer, with no media server.
3. **Real AI boxes.** The laptop samples about one frame per second and runs `grounding-dino-tiny` on it. Boxes are drawn only where the model returned them, with the model name, device, inference time and model score shown.
4. **Capture.** The operator saves a frame as an observation with its evidence image, GPS (or a labelled manual location) and a note. Every observation starts as `needs review`.
5. **Review.** A human confirms, corrects, dismisses or requests more information. The original class and the full review history are kept.
6. **Four lenses.** One observation is explained for Government, Insurance, Telecom and Emergency users from rule-based domain packs.
7. **Ask Mappa.** Questions are answered from stored records only, using keyword rules. There is no language model in the answer path.

### Honesty rules

- **Live:** phone video, AI boxes, saved observations, review history, lenses, Ask Mappa.
- **Synthetic:** the five seed observations are marked `DEMO / SYNTHETIC` with synthetic coordinates. The prerecorded fallback clip is always labelled `PRERECORDED DEMO CLIP` and never called live.
- AI output is a candidate, never a verdict. An empty result says "No supported detections on this analysed frame", never "safe".
- Insurance shows no risk score or premium. Telecom shows no signal quality. Emergency declares no incident. No official integrations are claimed.

## Run it

### Prerequisites

Node.js with npm, [uv](https://docs.astral.sh/uv/) (Python 3.12), [mkcert](https://github.com/FiloSottile/mkcert), and an Apple Silicon Mac for the `mps` device (`VISION_DEVICE=cpu` works, about 2x slower).

### One-time setup (needs internet)

1. Install dependencies: `npm install`, then `cd server && uv sync`.
2. Download the models: `cd server && uv run python scripts/download_model.py`. Later runs use `HF_HUB_OFFLINE=1`.
3. Create the map file `public/maps/ilorin.pmtiles` with the `pmtiles extract` command in [`docs/build/blocks/0-downloads.md`](docs/build/blocks/0-downloads.md). It is not committed. Glyph fonts and sprites go in `public/maps/fonts/` and `public/maps/sprites/` (see [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)).
4. Run `mkcert -install`, then trust the mkcert root CA on the capture phone so the camera opens over HTTPS:
   - iPhone: AirDrop `$(mkcert -CAROOT)/rootCA.pem`, install the profile, then Settings, General, About, Certificate Trust Settings, switch it on.
   - Android: Settings, Security, Encryption and credentials, Install a certificate, CA certificate.
5. Optional: put your own clip at `public/demo/clip.mp4`. Not committed.
6. Demo photos: the records D-101 to D-110 are built from web photos in `public/demo/photos/` (founder decision, 19 Dec 2026; not committed). Each box is the real model's output on that photo, the location is synthetic, and every record is marked DEMO / SYNTHETIC. Run `cd server && HF_HUB_OFFLINE=1 uv run python -m scripts.analyse_demo_photos` after changing a photo or `server/app/domain/demo_photos.json`, then press Reset demo on `/demo`.

### Start it

1. Join the laptop and the phone to the same Wi-Fi router (see "Demo day on a router with no internet" below for the event).
2. `./scripts/dev.sh` regenerates the certificate for the current LAN IP, then starts the API (`127.0.0.1:8000`, restarted automatically if it dies) and the web app (HTTPS, `0.0.0.0:5173`). `./scripts/dev.sh --check` only prints the URLs.
3. Open `https://localhost:5173/demo` and press **Run test inference**. Every required row must say PASS.
4. Open `https://localhost:5173/command`, press **Connect phone**, and scan the QR code with the phone. Hold the phone sideways.
5. No phone video? Press **Use prerecorded clip** (labelled `PRERECORDED DEMO CLIP`, not live; the AI still runs live on it). It needs `public/demo/clip.mp4`.

Hot reload is off by default so a restart cannot wipe a live session. Set `MAPPA_HOT_RELOAD=on` to get it back. Configuration is in `.env.example`.

### Demo day on a router with no internet

The founder brings their own Wi-Fi router, the one every test so far ran on (laptop and Samsung Galaxy S20 FE on `192.168.0.x`). There is no phone hotspot.

- **Power.** Use the router's own adapter and an extension lead. Check there is a socket near the table before setting up.
- **Internet off.** Unplug the router's WAN cable. It still gives out Wi-Fi addresses with no internet.
- **The phone.** Turn mobile data off. When Android says the Wi-Fi has no internet, choose to stay connected. Turn off the Samsung setting that switches to mobile data automatically (look for "Switch to mobile data" or "Intelligent Wi-Fi" in the Wi-Fi settings). Otherwise the phone silently leaves the router and cannot reach the laptop.
- **The laptop.** Join the router only, and stop it auto-joining the venue Wi-Fi.
- **IP and certificate.** `./scripts/dev.sh` regenerates the certificate if the router gives the laptop a new address. The phone already trusts the mkcert root CA, so it does not need trusting again. Optionally reserve the laptop's address in the router's admin page so it never changes.
- **Busy venue radio.** Use the router's 5 GHz network if it has one, and keep the phone within a few metres.
- **Warm-up.** Run `./scripts/dev.sh` at least 10 minutes before. Open `/demo` and check every required row says PASS, then press **Run test inference** once.
- **Rehearse at home like the venue.** Unplugging the router's WAN cable is the real test, not just turning the laptop's Wi-Fi off.

The 4-minute demo script and the backups (the labelled prerecorded clip; `AI VISION OFFLINE` and seed data if the model fails) are in [`docs/build/blocks/H-rehearsal-recording.md`](docs/build/blocks/H-rehearsal-recording.md).

### Recording checklist

- Record the screen with Cmd+Shift+5 (Record Entire Screen), 3 to 5 minutes, the best full run. Add 5 seconds of the phone in hand, filmed with another phone. Show the AI timing line on screen at least once.
- Say what is live (phone video, AI on the laptop, capture, review) and what is synthetic (the seed records). If the clip was the source, say so.
- **The demo photos are web images, not yours.** Say so on the recording ("these are web photos; the boxes are the model's real output on them; the locations are synthetic"). They are copyrighted by their owners: the four with watermarks or a third party's credit are set aside in `public/demo/photos/not-for-demo/` and must never appear. Before a public showcase, decide whether to publish their evidence images at all. Press **Reset demo data** on `/demo` before recording (tick "Also delete my live captures").
- The seed photo blur only covers fixed areas of one photo (`PRIVACY_BLUR_REGIONS` in `server/app/seed.py`), so no seed photo you add may show people or number plates.
- `public/demo/clip.mp4` does not exist yet. Recording your own clip is a task for you before the rehearsal, and the clip backup only works once it exists.
- Before keeping the recording: no faces, number plates, house numbers, notifications or personal tabs visible. Re-record or blur.

### Tests

```bash
npm test                   # vitest: components, hooks, data sources
npm run typecheck && npm run build
cd server && uv run pytest # API, services, WebSocket handlers (real model test is opt-in: -m model)
```

### Pages

| Route | Purpose |
|---|---|
| `/` | Landing |
| `/command` | Laptop workspace: Live Capture, Map & Review, Domain Lenses and Ask, Packs |
| `/pair` and `/capture/:token` | Phone pairing and camera screen |
| `/observations/:id` | Observation detail |
| `/demo` | Pre-flight checks and demo reset |

## Troubleshooting

- **Page will not load on the phone:** the router may isolate clients (client or AP isolation), the phone may have left the router for mobile data (see the demo-day phone settings), or the laptop's IP changed. Re-run `./scripts/dev.sh` and rescan.
- **Camera will not open:** the phone does not trust the certificate. Repeat setup step 4 and check the `/demo` certificate row.
- **No video:** reload both pages, press Connect phone again, or use the prerecorded clip.
- **No GPS indoors:** the Save observation card on Live Capture shows Manual lat and Manual lon fields; typed coordinates are labelled `MANUAL LOCATION`, and empty fields save with no location.
- **AI offline:** restart `./scripts/dev.sh`, then check `/demo`.

## Limitations

- **The reviewer guard is not real authentication.** Reviewer routes accept only requests whose original client is the laptop itself; phone routes need the pairing token or phone secret. Hackathon grade.
- Model scores are not probabilities. Missed and false detections are normal (`grounding-dino-tiny`, box threshold 0.30, text threshold 0.25).
- People and vehicles are detected as present only. Nothing identifies a person or reads a plate, and every `person` box is blurred in saved evidence.
- Tested on one Android phone (Chrome) over a router. The run at the venue, with the router's WAN cable unplugged, is still open; see [`docs/build/MANUAL-CHECKS.md`](docs/build/MANUAL-CHECKS.md).
- No audio, no raw video storage: only frames the operator saves.

## Architecture

```
Phone (getUserMedia, GPS, WebRTC sendonly)
   | WebRTC media, peer to peer          | HTTPS/WSS: pairing, telemetry, signalling
   v                                     v
Laptop: Vite HTTPS :5173 (serves app and map, proxies /api to 127.0.0.1:8000)
        Browser /command: WebRTC recvonly -> video -> frame sampler -> POST /api/vision/infer-frame
        FastAPI: sessions, pairing, signalling, vision, observations, review, packs, ask
        grounding-dino-tiny on MPS, SQLite (server/data), evidence JPEGs
```

Full spec: [`docs/build/CORE.md`](docs/build/CORE.md). Decisions and why: [`DECISIONS.md`](DECISIONS.md). Build progress: [`docs/build/PROGRESS.md`](docs/build/PROGRESS.md).

## AI agents and tools used

### In the product (runtime)

| Tool | Role | Licence |
|---|---|---|
| [`IDEA-Research/grounding-dino-tiny`](https://huggingface.co/IDEA-Research/grounding-dino-tiny) | Open-vocabulary object detection on sampled frames | Apache-2.0 |
| [`google/owlvit-base-patch32`](https://huggingface.co/google/owlvit-base-patch32) | Fallback detector, downloaded but not needed (Grounding DINO met the latency target) | Apache-2.0 |
| PyTorch 2.16.0, Transformers 5.27.1, Pillow | Model inference on Apple MPS, image handling and person blurring | BSD/Apache-2.0, Apache-2.0, MIT-CMU |

No hosted AI API is called. Ultralytics was deliberately avoided (AGPL).

### Used to build it

| Agent or tool | How |
|---|---|
| **Claude Code** (Anthropic) | The coding agent that built the app. Work was split into blocks (0, A to I, plus U for the UI), one session each, following [`docs/build/CORE.md`](docs/build/CORE.md): read the spec and progress log, build test-first, run exit checks, log progress, commit. |
| **Impeccable** design skill | Design skill installed for this project (its local config is in `.impeccable/`, not committed). |
| Founder's designs | The Live Capture, Map & Review, Lenses, Packs and phone camera screens were designed by the founder and implemented from those mocks. |

### Open-source code and data

| Package | Use | Licence |
|---|---|---|
| React 19, React Router | UI and routing | MIT |
| Vite 8, `@vitejs/plugin-basic-ssl` | Dev server, HTTPS | MIT |
| Tailwind CSS 4, class-variance-authority, clsx, tailwind-merge | Styling | MIT |
| lucide-react | Icons | ISC |
| MapLibre GL JS, `pmtiles`, `@protomaps/basemaps` | Offline map rendering and style | BSD-3-Clause |
| qrcode.react | Pairing QR code | ISC |
| zod | API response validation | MIT |
| Vitest, Testing Library, jsdom | Frontend tests | MIT |
| FastAPI, Uvicorn, Pydantic, httpx, python-multipart | API server | MIT / BSD |
| pytest | Backend tests | MIT |
| uv, mkcert | Python tooling, local HTTPS certificates | MIT / BSD-3-Clause |
| Poppins, Urbanist, JetBrains Mono (via `@fontsource`) | Fonts | OFL-1.1 |
| OpenStreetMap data via Protomaps builds | Ilorin basemap, extracted with the `pmtiles` CLI | ODbL, attribution `© OpenStreetMap contributors` stays visible |
| `protomaps/basemaps-assets` | Map glyph fonts and sprites | OFL / MIT |

The full list with sources and the items still to verify is in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

## Design system

All tokens live in [`src/styles/tokens.css`](src/styles/tokens.css) (Tailwind v4 `@theme`).
Default Tailwind colours, radii and shadows are **reset**, so only brand tokens exist
("Don't introduce colours outside the tokens").

| Area | Tokens / classes |
| --- | --- |
| Colour | `lime #D8FF00`, `navy #102C40`, `paper #F7FAFC`, `white`, `mist #EEF2F5`, `line #DDE3E8`, `slate #5A6E7C`, `navy-deep #0A1C29`, `navy-soft #1E4A69`, `grid-line` (navy 10%) |
| Poster type (Poppins) | `type-headline` 88/900, `type-headline-landscape` 74/900, `type-band` 42/800, `type-byline` 30/800, `type-bubble-title` 30, `type-bubble-body` 21 |
| Interface type (Urbanist) | `type-stat` 64/500, `type-greeting` 26, `type-card-title` 19, `type-body` 15, `type-caption` 13 |
| Spacing | default 4px scale (`p-2` = 8, `p-4` = 16, `p-6` = 24) + `edge` 56px, `grid` 60px |
| Radius | `rounded-sm` 16, `rounded-card` 26, `rounded-sticker` 40, `rounded-pill` 999 |
| Shadow | `shadow-sticker` (0 18 40 navy 35%), `shadow-bubble` (0 10 24 navy 28%) |
| Ground | `bg-ground`: lime with 60px navy-10% grid |

### Contrast rules (enforced in components)

- On **lime**: text is always **navy**. Never paper, white or slate.
- On **navy**: text is **paper** or **lime**.
- **slate** is for captions on white or mist only.

### Components

- `src/components/ui`: `Button`, `Card`, `Stat`, `PillTabs`, `Input` (UI-cutout pattern: mist ground, white cards, lime hero card, pill tabs)
- `src/components/brand`: `Sticker` (14px white border, always rotated), `Band` (navy, -1.5°), `SpeechBubble`, hand-drawn strokes (`Underline`, `CurlyArrow`, `Burst`, `Crosshatch`)

Import with the `@/` alias, e.g. `import { Button } from "@/components/ui"`.

### Rules from the brand doc worth remembering

No gradients, no emoji, no new colours. One band and one bubble per post. Keep 56px (`edge`) clear around frame edges.
Hand-drawn strokes are for arrows, underlines and bursts only, never icons. Icons inside cutouts are 2px navy line icons.

### Notes

- Fonts are self-hosted via `@fontsource/poppins` and `@fontsource-variable/urbanist`. No font files were uploaded in the brand doc, so these are the Google Fonts families it names.
- The brand doc lists no components or assets yet (no logo, by design: "No logo, no tagline").
