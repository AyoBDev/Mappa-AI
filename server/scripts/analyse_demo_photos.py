"""Run the real model once on each demo photo and store its output for the seed.

    cd server && HF_HUB_OFFLINE=1 uv run python -m scripts.analyse_demo_photos

Reads the committed manifest (app/domain/demo_photos.json), analyses each listed photo in
public/demo/photos exactly as the live app analyses a frame (the photo's pack prompts plus the
road-user prompts, the same resize), and writes public/demo/photos/analysis.json. Then press
Reset demo on /demo (or restart the API) so the seed builds the records. Re-run it whenever a
photo or the manifest changes: the seed skips any photo that changed since it was analysed.
"""

from __future__ import annotations

import json
import sys
from datetime import UTC, datetime
from pathlib import Path

from PIL import Image

from app.config import Settings
from app.demo_photos import ANALYSIS_FILE_NAME, choose_detection, load_manifest, photo_sha256
from app.domain.road_users import combine_prompts, load_road_user_prompts
from app.domain.views import load_packs
from app.schemas import DomainPack
from app.vision import service
from app.vision.adapter import VisionAdapter, create_adapter

SCORE_DECIMALS = 3


def analyse_photo(adapter: VisionAdapter, photo: Path, pack: DomainPack, *, max_side_px: int, now: datetime) -> dict:
    """The model's output on one photo, in the shape the seed reads."""
    with Image.open(photo) as opened:
        frame = service.resize_for_inference(opened.convert("RGB"), max_side_px)
    prompts = combine_prompts(pack.prompts, load_road_user_prompts())
    status, detections, _raw, inference_ms, error = service.run_inference(adapter, frame, prompts)
    if status == "error":
        raise RuntimeError(f"The model failed on {photo.name}: {error}")
    model = adapter.model_info()
    return {
        "file": photo.name,
        "photoSha256": photo_sha256(photo),
        "packId": pack.id,
        "packVersion": pack.version,
        "model": {"provider": model.provider, "name": model.name, "version": model.version},
        "computeDevice": adapter.compute_device,
        "frameMaxSidePx": max_side_px,
        "inferenceMs": inference_ms,
        "analysedAt": now.isoformat(),
        "detections": [
            {
                "label": detection.label,
                "classKey": detection.class_key,
                "score": round(detection.score, SCORE_DECIMALS),
                "bbox": detection.bbox.model_dump(),
            }
            for detection in sorted(detections, key=lambda detection: -detection.score)
        ],
    }


def main() -> int:
    settings = Settings.from_env()
    photos_dir = settings.demo_photos_dir
    adapter = create_adapter(settings)
    adapter.start()
    adapter.wait_for_load()
    if adapter.status != "ready":
        print(f"The model did not load ({adapter.status}). Is HF_HUB_OFFLINE=1 set and the model cached?")
        return 1

    packs = load_packs()
    records: dict[str, dict] = {}
    for record in load_manifest():
        photo = photos_dir / record.file
        if not photo.is_file():
            print(f"{record.id}: SKIPPED, {record.file} is not in {photos_dir}")
            continue
        entry = analyse_photo(adapter, photo, packs[record.pack_id], max_side_px=settings.max_inference_side_px, now=datetime.now(UTC))
        chosen = choose_detection(entry["detections"], record.class_key)
        found = f"{chosen['label']} {chosen['score']}" if chosen else f"NOT FOUND ({record.class_key}); this record will be skipped"
        print(f"{record.id}: {record.file} -> {found} ({entry['inferenceMs']} ms)")
        records[record.id] = entry

    (photos_dir / ANALYSIS_FILE_NAME).write_text(json.dumps({"records": records}, indent=1))
    print(f"Wrote {photos_dir / ANALYSIS_FILE_NAME}. Press Reset demo on /demo to rebuild the records.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
