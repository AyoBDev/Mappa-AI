Demo photos for the synthetic records D-101 to D-110 (founder decision, 19 Dec 2026: web photos, not the founder's own). Nothing in this folder is committed except this README.

- `server/app/domain/demo_photos.json` (committed) says which photo becomes which record, with which pack and class, and any hand-placed privacy blur regions.
- `cd server && HF_HUB_OFFLINE=1 uv run python -m scripts.analyse_demo_photos` runs the real model on each listed photo and writes `analysis.json` here. Then press Reset demo on `/demo`.
- A photo that changed since it was analysed, or where the model did not find the chosen class, is skipped. With no usable photo the placeholder records D-001 to D-005 come back.
- People and the lower part of every vehicle are blurred before the evidence is stored. Look at each record's evidence after changing anything.
- `not-for-demo/` holds photos that must never appear: stock watermarks, a third party's credit, a child.
- These photos belong to their owners. Say on the recording that they are web photos, and decide before a public showcase whether to publish their evidence images.
