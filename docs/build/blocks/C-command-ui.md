# Block C: Command centre shell (on seed data)

Hours 4–6. Builds every desktop screen against the Block B API, using seed data. No phone or live video yet. Read `server/app/schemas.py` for the response shapes; do not re-read the backend code.

## Files to create

| File | Contents |
|---|---|
| `vite.config.ts` (edit) | `server.host: "0.0.0.0"`, `port: 5173`, `strictPort: true`; `server.https` from `certs/cert.pem` + `certs/key.pem` if present, else `@vitejs/plugin-basic-ssl` with a console warning; `server.proxy["/api"] = { target: "http://127.0.0.1:8000", ws: true, xfwd: true }`; vitest config (`environment: "jsdom"` only if needed). |
| `package.json` (edit) | scripts: `test: "vitest run"`. |
| `src/config.ts` | Reads `import.meta.env.VITE_*` once; exports typed constants (frame interval, max side, map mode/URLs, app mode). |
| `src/lib/schemas.ts` | zod schemas mirroring `server/app/schemas.py` (camelCase). |
| `src/lib/dataSource.ts` | `interface DataSource { mode: "live" \| "showcase"; listObservations(q); getObservation(id); review(id, req); getDomainView(id, domain); listDomainPacks(); getDomainPack(id); ask(req); evidenceUrl(evidenceId) }`. Every page uses only this, so Block I can add a showcase implementation without touching pages. |
| `src/lib/dataSource.api.ts` | `ApiDataSource` using `src/lib/api.ts`; validates every response with zod. |
| `src/lib/api.ts` | `apiFetch(path, init)` with typed errors; also live-only calls (health, sessions) used in later blocks. |
| `src/lib/DataSourceProvider.tsx` | React context providing the chosen `DataSource` (`api` now). |
| `src/main.tsx` / `src/App.tsx` (edit) | `react-router-dom` routes: `/`, `/command`, `/capture/:token`, `/pair`, `/observations/:id`, `/demo`. Move the current design-system showcase to `/design` so it is not lost. |
| `src/pages/Landing.tsx` | Poster style: headline, one `Band` ("Connect a device. Observe the world."), button to `/command`. |
| `src/pages/Command.tsx` | Layout below; composes feature components only. |
| `src/pages/ObservationDetail.tsx` | Detail + review + four lens tabs. |
| `src/pages/Demo.tsx` | Placeholder checklist from `/api/health` + reset with typed confirmation. (Expanded in Block G.) |
| `src/features/observations/` | `ObservationList`, `ObservationDrawer`, `ReviewButtons`, `ReviewHistory`, `EvidenceImage` (draws bbox on the evidence frame), `useObservations` hook. |
| `src/features/domains/` | `DomainTabs` (PillTabs), `DomainLensPanel`, `useActiveDomain` (state in URL query `?domain=`). |
| `src/features/ask/` | `AskMappaCard`: 5 suggestion chips + text box; shows answer, cited IDs (clickable) and limitations; label "Answers built only from this session's stored records." |
| `src/features/map/` | `MappaMap`: MapLibre with `pmtiles` protocol (offline) or online style per config; observation pins; synthetic pins hatched + tagged; `onPinClick`; error state "Map unavailable" while the list keeps working. Leave a `devicePosition` prop (used in Block D). |
| `src/components/ui/StatusPill.tsx` | Variants from CORE §8 (`live`, `connecting`, `offline`). |
| `src/components/ui/LabelTag.tsx` | Sticker-style tag for `DEMO / SYNTHETIC`, `MANUAL LOCATION`, etc. |

## Command centre layout (1440 px; must also work at 1280)
- **Header (64 px):** "Mappa · Infrastructure Intelligence", `DomainTabs`, status pills (Stream, AI, GPS; show `STREAM OFFLINE` for now), **Connect phone** button (disabled with tooltip "Available after Block D" is fine), `DEMO MODE` tag when synthetic records are shown.
- **Left (~62%):** video panel placeholder (navy, 16:9, idle message), AI view placeholder, Capture button (disabled).
- **Right (~38%):** event timeline placeholder, device card placeholder, `AskMappaCard`.
- **Bottom band (320 px):** `MappaMap` + `ObservationList` side by side.
- **Drawer:** opens on pin/list click: `EvidenceImage`, metadata (source, time, coords + accuracy + `locationSource`, model, score, original vs current class, note), `ReviewButtons` (each asks for an optional note; `correct` opens a class picker from the active pack's prompts), `ReviewHistory`, `DomainLensPanel` for the active domain.

## Detail page `/observations/:id`
Everything in the drawer, plus prompt set id/version, model provider/version/device, and the four lenses as tabs.

## Tests first (vitest + Testing Library, written before each component)
1. `dataSource.api.test.ts` (fake `fetch`): valid responses parse into typed objects; a malformed response rejects with a typed validation error; API error bodies become typed errors with `requestId`.
2. `StatusPill.test.tsx`: exact wording for each state; an offline state never renders the text `LIVE`.
3. `ObservationList.test.tsx`: synthetic items show the `DEMO / SYNTHETIC` tag; real items do not; newest first.
4. `ReviewButtons.test.tsx`: Correct cannot be submitted until a class is chosen; each action calls `DataSource.review` with the right payload; optional note passed through.
5. `ReviewHistory.test.tsx`: renders rows in order with previous → new state.
6. `DomainLensPanel.test.tsx`: switching domain changes relevance/workflow text; the observation ID shown stays the same; `cannotConclude` items are visible.
7. `AskMappaCard.test.tsx`: chip click sends its question; answer shows cited IDs as links and limitations; the "built only from stored records" label is present.
8. `MappaMap.test.tsx` (mock `maplibre-gl`): when the map errors, "Map unavailable" shows and the observation list still renders.
9. `config.test.ts`: missing or invalid env values fall back to documented defaults.

## Exit checks
- [ ] All tests above written first and passing (`npm test 2>&1 | tail -20`).
- [ ] Manual, FastAPI running, Wi-Fi off: `/command` shows 5 synthetic pins on the offline Ilorin map, each tagged `DEMO / SYNTHETIC`.
- [ ] Manual: review a seed observation; history row appears; refresh keeps it.
- [ ] Manual: layout checked at 1280 and 1440 widths.
- [ ] `npm run typecheck` and `npm run build` pass.

## Do not
- No phone pairing, video or inference calls yet.
- No new colours; use CORE §8.
