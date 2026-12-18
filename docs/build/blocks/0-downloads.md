# Block 0: Internet-once downloads

**Needs internet. Do this before Block A.** The laptop was offline when the spec was written (`brew` could not resolve `formulae.brew.sh`). Nothing can be built until this block passes.

## Goal
Get every package, model and map file onto the laptop so the rest of the build and the demo work with Wi-Fi off.

## Steps

0. Check connectivity first: `curl -sS -o /dev/null -w "%{http_code}\n" --max-time 8 https://pypi.org/simple/`. If it is not `200`, stop and tell the founder the laptop is offline. Do not continue.
1. Tools (founder runs if the agent's shell cannot): `brew install uv mkcert`. Then `mkcert -install`.
2. Add to `.gitignore` if missing: `certs/`, `server/data/`, `.venv/`, `tools/`, `public/maps/*.pmtiles`.
3. Python project:
   - `mkdir -p server && cd server && uv init --no-readme --python 3.12` (if `pyproject.toml` does not exist).
   - `uv add fastapi "uvicorn[standard]" pydantic python-multipart pillow torch transformers httpx pytest`
   - Note the installed `transformers` version in `PROGRESS.md`; pin exact versions in `pyproject.toml`.
4. Frontend: `npm install react-router-dom maplibre-gl pmtiles @protomaps/basemaps qrcode.react zod` and `npm install -D vitest jsdom @testing-library/react @testing-library/jest-dom @vitejs/plugin-basic-ssl`. Log to a file, show the tail only.
5. Model cache: create `server/scripts/download_model.py` that calls `AutoProcessor.from_pretrained` and `AutoModelForZeroShotObjectDetection.from_pretrained` for `IDEA-Research/grounding-dino-tiny`, and `OwlViTProcessor` / `OwlViTForObjectDetection` for `google/owlvit-base-patch32`. Run it. Record each model card's licence in `THIRD_PARTY_NOTICES.md`.
6. Offline map:
   - Download the `pmtiles` CLI binary for macOS arm64 from github.com/protomaps/go-pmtiles releases into `tools/` (gitignored).
   - Pick a current build date from https://maps.protomaps.com/builds.
   - `tools/pmtiles extract https://build.protomaps.com/<YYYYMMDD>.pmtiles public/maps/ilorin.pmtiles --bbox=4.45,8.38,4.70,8.60 --maxzoom=15`
   - Copy the glyph PBFs for the fonts the chosen `@protomaps/basemaps` style uses (e.g. Noto Sans Regular, Medium, Italic) and the sprite files from github.com/protomaps/basemaps-assets into `public/maps/fonts/` and `public/maps/sprites/`. Check the installed `@protomaps/basemaps` README for the exact font names and API.
7. Test harness (needed for TDD from Block B on):
   - `server/pyproject.toml`: `[tool.pytest.ini_options]` with `testpaths = ["tests"]`, `addopts = "-q -m 'not model'"`, `markers = ["model: runs the real vision model (slow, opt-in)"]`.
   - `server/tests/test_smoke.py`: one trivial passing test.
   - `package.json` script `"test": "vitest run"`; vitest config in `vite.config.ts` with `environment: "jsdom"` and a setup file importing `@testing-library/jest-dom/vitest`.
   - `src/smoke.test.ts`: one trivial passing test.
8. Founder media (founder task, not the agent): 6–10 real Ilorin photos into `public/demo/photos/`, and one short real clip as `public/demo/clip.mp4`. If missing, note it in `PROGRESS.md` and continue.

## Exit checks
- [ ] `uv run python -c "import torch; print(torch.backends.mps.is_available())"` prints `True`.
- [ ] With Wi-Fi off: `HF_HUB_OFFLINE=1 uv run python server/scripts/download_model.py` succeeds from cache.
- [ ] `public/maps/ilorin.pmtiles` exists and is non-empty; fonts and sprites present.
- [ ] `npm run typecheck` still passes.
- [ ] `uv run pytest` and `npm test` both run and pass their smoke test.
- [ ] `PROGRESS.md` lists anything still missing (especially founder media).

## Do not
- Do not start writing app code in this block.
- Do not commit `.pmtiles`, model files or `certs/`.
