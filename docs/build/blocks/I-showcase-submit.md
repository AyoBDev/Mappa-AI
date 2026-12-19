# Block I: Showcase build and submission

Hours 16.5–18. **Needs internet** (upload and deploy). The hackathon rule: "Give a demo link, or a recording link if your project cannot be hosted. The demo must open without signing in."

Submit: (1) the recording link (required) and (2) the showcase link (recommended). If time is short, submit the recording alone; never skip it.

## Tests first (vitest, written before the showcase code)
1. `intents.test.ts`: every case in `shared/ask_cases.json` passes against the TS port.
2. `buildDomainView.test.ts`: every case in `shared/domain_view_cases.json` passes against the TS port.
3. `dataSource.showcase.test.ts` (fake `fetch` that fails on any `/api` URL): loads `session.json`; list/detail/lens/ask work; zero `/api` requests; review writes to `localStorage` only and survives a reload.
4. `ShowcaseBanner.test.tsx`: banner rendered on every route (iterate the route list); no route renders the text `LIVE`.
5. `ShowcaseRoutes.test.tsx`: `/capture/x`, `/pair`, `/demo` show "Not available in the showcase"; "Watch the live recording" links to `VITE_RECORDING_URL`.

## I1. Showcase mode (agent)
- `src/lib/dataSource.showcase.ts`: implements `DataSource` from `public/showcase/session.json`. No `/api` calls at all.
- Domain views: port `build_domain_view` to `src/features/domains/buildDomainView.ts`.
- Ask Mappa: port `server/app/ask/intents.py` to `src/features/ask/intents.ts`. vitest runs every case in `shared/ask_cases.json` against it (same cases as pytest, so the two cannot drift).
- Review actions: stored in `localStorage` only; visible note "Changes in this showcase are saved only in your browser."
- `RECORDED SESSION · <date> · NOT LIVE` banner on every page. No `LIVE` pill anywhere. "Connect phone" becomes "Watch the live recording" linking to the recording URL (`VITE_RECORDING_URL`).
- Video panel: embed the recording (YouTube/Drive iframe) or show the evidence frames; AI view shows exported real results.
- Phone routes (`/capture`, `/pair`) and `/demo` show "Not available in the showcase".
- Map: `VITE_MAP_MODE=online` (OpenFreeMap) or ship the `.pmtiles` if the chosen host allows the file size. OSM attribution visible.
- Routing: hash routing in showcase mode, or the host's SPA fallback (GitHub Pages `404.html` copy, Netlify/Cloudflare `_redirects`).
- `npm run build:showcase` → `VITE_APP_MODE=showcase vite build --outDir dist-showcase`.

## I2. Deploy (founder, from their own account)
Agent writes exact steps in the README for **one** host. Default choice: Netlify drag-and-drop of `dist-showcase/` (or GitHub Pages if the founder already has GitHub). The agent does not create accounts, log in or upload.

## I3. Recording upload (founder)
YouTube → Unlisted, or Google Drive → Share → "Anyone with the link" → Viewer. Put the URL in `VITE_RECORDING_URL` and rebuild the showcase.

## I4. Verify signed-out
Open both links in a private window on a laptop and on a phone, signed out of everything:
- Recording plays with no sign-in prompt.
- Showcase loads, banner visible, observation opens with its evidence and real boxes, all four lenses switch, signal-quality question answers "No" with IDs.

## I5. Submission text (fill in and paste)
> **Demo (recording):** <link>. Real phone camera streamed to a laptop over a local Wi-Fi router with its internet cable unplugged; AI inference (Grounding DINO tiny) runs on the laptop. The system runs offline, so it is not hosted live.
> **Interactive showcase (read-only, no sign-in):** <link>. Replays the real session from the recording; synthetic demo records are labelled.
> **Code:** <repo link, if submitting one>.

## Exit checks
- [ ] Tests above written first and passing (`npm test 2>&1 | tail -20`).
- [ ] `npm run build:showcase` succeeds; `dist-showcase/` works from a plain static server (`npx serve dist-showcase` or `python3 -m http.server`).
- [ ] Both links verified signed-out (founder confirms).
- [ ] Final report written in `PROGRESS.md`: what works, what is simulated, what was verified on the real phone and what was not, known limitations.
