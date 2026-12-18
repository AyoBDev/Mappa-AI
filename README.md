# Mappa

Mappa turns a phone camera into evidence-backed observations on a map. A phone streams video to a laptop, a real open-vocabulary model analyses sampled frames, the operator saves one as an observation, a human reviews it, and the same observation is read through four lenses (Government, Insurance, Telecom, Emergency).

**Live:** phone video over WebRTC, the AI boxes (grounding-dino-tiny on the laptop), saved observations, review history, the lenses and Ask Mappa (answers built from stored records only).
**Synthetic:** the five seed observations are marked `DEMO / SYNTHETIC` with synthetic coordinates. The prerecorded clip is always labelled `PRERECORDED DEMO CLIP` and is never called live. AI output is a candidate: every saved observation starts as `needs review`.

## Setup (once, with internet)

1. Install Node, `uv`, `mkcert`. Run `npm install` and `cd server && uv sync`.
2. Download the models: `cd server && uv run python scripts/download_model.py` (Block 0). Later runs use `HF_HUB_OFFLINE=1`.
3. Get the map file `public/maps/ilorin.pmtiles` (see `THIRD_PARTY_NOTICES.md`).
4. `mkcert -install`, then trust the mkcert root CA on the capture phone so the camera opens:
   - iPhone: AirDrop `$(mkcert -CAROOT)/rootCA.pem`, install the profile, then Settings, General, About, Certificate Trust Settings, switch it on.
   - Android: Settings, Security, Encryption and credentials, Install a certificate, CA certificate.
5. Optional fallback: put a clip you own at `public/demo/clip.mp4`, and your own photos in `public/demo/photos/` (used by the warm-up and the benchmark). Neither is committed.

## Demo day

1. Join the laptop and the phone to the hotspot.
2. `./scripts/dev.sh` (regenerates the certificate for the new LAN IP, starts the API and the web app).
3. Open `https://localhost:5173/demo`. Press **Run test inference**. Every required row must say PASS.
4. Open `/command` and press **Connect phone**; scan the QR code with the phone. Hold the phone sideways.
5. No phone video? Press **Use prerecorded clip** (labelled, not live).

## Troubleshooting

- **Page will not load on the phone:** the hotspot may isolate clients, or the IP changed. Re-run `./scripts/dev.sh` and rescan.
- **Camera will not open:** the phone does not trust the certificate. Repeat setup step 4 and check the `/demo` certificate row.
- **No video:** reload both pages, press Connect phone again, or use the prerecorded clip.
- **No GPS indoors:** the capture dialog offers **Pick location on map**; it is labelled `MANUAL LOCATION`.
- **AI offline:** restart `./scripts/dev.sh` (it restarts the API itself), then check `/demo`.

## Limitations (read before relying on it)

- **The reviewer guard is not real authentication.** Reviewer routes only accept requests whose original client is the laptop itself; phone routes need the pairing token or phone secret. This is hackathon-grade.
- Model scores are not probabilities. A missed or false detection is normal (grounding-dino-tiny, thresholds box 0.30 and text 0.25).
- People and vehicles are detected as present only, by type. Nothing identifies a person or reads a plate; saved evidence has every `person` box blurred.
- The Insurance view shows no risk score or premium; Telecom shows no signal quality; Emergency declares no incident. No official integrations are claimed.
- Tested on one Android phone and a router, not yet on the demo hotspot.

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
