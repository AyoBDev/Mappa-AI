# Decisions

One entry per decision: date, block, what, why.

## 18 Dec 2026, Block 0

1. **Pinned versions.** `torch==2.16.0` and `transformers==5.27.1` are pinned exactly in `server/pyproject.toml` (other packages use `>=`, with exact versions fixed by `server/uv.lock`). Why: the vision code in Block A/E depends on the processor post-processing API, which changes between transformers releases.
2. **Both models are Apache-2.0** (read from the model card metadata). Recorded in `THIRD_PARTY_NOTICES.md`. Grounding DINO tiny stays the primary choice; OWL-ViT is the fallback.
3. **Offline check scope.** The "offline cache" exit check is run with `HF_HUB_OFFLINE=1`, which proves the cache is complete without turning Wi-Fi off. `HF_HUB_OFFLINE=1` makes the Hugging Face client refuse every network call, so this is an equivalent test.
4. **Font set.** Only Noto Sans Regular, Medium and Italic glyphs are copied. Those are the fonts `@protomaps/basemaps` references for Latin text. Noto Sans Devanagari is also referenced but only for Indic scripts, so it is not needed for Ilorin.
5. **Sprites.** Copied `v4` light sprites (1x and 2x) to `public/maps/sprites/v4/`. The Block C map style must point at `/maps/sprites/v4/light`.
6. **Map extent.** Bounding box `4.45,8.38,4.70,8.60`, max zoom 15, as the block specifies. The file is 7.2 MB.
7. **Smoke test location.** The vitest smoke test is `src/test/smoke.test.ts` (the block said `src/smoke.test.ts`). It sits beside `src/test/setup.ts` so test support files live in one folder. Vitest finds it either way.
8. **Slow-network handling.** The OWL-ViT weights (about 613 MB) download at about 0.8 MB/s on this connection, and the Hugging Face client stalled twice. Decision: run one detached download with `HF_HUB_DISABLE_XET=1` (the default Xet backend sat at 0 bytes, the plain HTTP backend streamed), poll it, and never run two at once (parallel runs corrupt the `.incomplete` blob).
