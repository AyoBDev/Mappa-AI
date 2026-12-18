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
