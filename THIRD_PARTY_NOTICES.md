# Third-party notices

Licences below were read from the source named in each row on 18 December 2026. Anything not listed has not been checked yet (Block I re-checks the full dependency list before submission).

## Models (Hugging Face, downloaded once, then run offline)

| Model | Use | Licence | Source of the licence |
|---|---|---|---|
| `IDEA-Research/grounding-dino-tiny` | Primary open-vocabulary detector | Apache-2.0 | Model card metadata (`huggingface.co/api/models/IDEA-Research/grounding-dino-tiny`, `cardData.license`) |
| `google/owlvit-base-patch32` | Fallback detector | Apache-2.0 | Model card metadata (`huggingface.co/api/models/google/owlvit-base-patch32`, `cardData.license`) |

Ultralytics is deliberately not used (AGPL).

## Map data and assets

| Asset | Where | Licence / attribution |
|---|---|---|
| Ilorin map extract (`public/maps/ilorin.pmtiles`, not committed) | Protomaps basemap build, extracted with the `pmtiles` CLI | Map data derived from OpenStreetMap, © OpenStreetMap contributors (ODbL). The file's own attribution string is `© OpenStreetMap`. The attribution must stay visible in the app. |
| Glyph PBF fonts (`public/maps/fonts/`) | `protomaps/basemaps-assets` (Noto Sans Regular, Medium, Italic) | SIL Open Font License (per the repository README) |
| Sprites (`public/maps/sprites/`) | `protomaps/basemaps-assets` | Derived from MIT-licensed `tangrams/icons` (per the repository README) |

The `.pmtiles` file is not committed (gitignored). Model weights stay in the Hugging Face cache and are not committed.

## Code dependencies

Licences read from the installed packages' own metadata (`node_modules/<pkg>/package.json`, Python `importlib.metadata`) on 18 December 2026. Block I still re-checks the full transitive list.

| Package | Version | Code licence |
|---|---|---|
| React | 19.3.1 | MIT |
| Vite | 8.4.4 | MIT |
| Tailwind CSS | 4.3.5 | MIT |
| MapLibre GL JS | 6.22.0 | BSD-3-Clause |
| pmtiles | 4.5.0 | BSD-3-Clause |
| @protomaps/basemaps | 5.7.2 | BSD-3-Clause |
| qrcode.react | 4.2.0 | ISC |
| zod | 4.6.7 | MIT |
| FastAPI | 0.168.3 | MIT |
| PyTorch | 2.16.0 | Apache-2.0 plus bundled BSD, MIT, ISC, Zlib and BSL-1.0 components (package metadata) |
| Transformers | 5.27.1 | Apache-2.0 |
| Pillow | 13.0.0 | MIT-CMU |

## Fonts

| Font | Package | Licence |
|---|---|---|
| Poppins | `@fontsource/poppins` 5.3.1 | OFL-1.1 (package metadata) |
| Urbanist | `@fontsource-variable/urbanist` 5.3.1 | OFL-1.1 (package metadata) |

## To verify

- Protomaps basemap tiles: the data is OpenStreetMap (ODbL), but the Protomaps build's own terms were not re-read for this block.
- The founder's demo photos and clip are the founder's own and are not committed; check you own what you publish.
