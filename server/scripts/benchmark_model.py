"""Block A1 spike: time zero-shot detectors on local photos.

Throwaway benchmark. Nothing in server/app or src may import this file.

Run from server/ with the cache only (no network):
    HF_HUB_OFFLINE=1 uv run python scripts/benchmark_model.py
    HF_HUB_OFFLINE=1 uv run python scripts/benchmark_model.py --model google/owlvit-base-patch32

Photos come from public/demo/photos/ when it exists, otherwise from --photos-dir
(default ~/Downloads). The first image on each device is a warm-up and is excluded
from the timings. Time covers preprocessing, the forward pass and post-processing.
"""

from __future__ import annotations

import argparse
import inspect
import statistics
import time
from pathlib import Path

import torch
from PIL import Image
from transformers import AutoModelForZeroShotObjectDetection, AutoProcessor

REPO_ROOT = Path(__file__).resolve().parents[2]
DEMO_PHOTOS_DIR = REPO_ROOT / "public" / "demo" / "photos"
FALLBACK_PHOTOS_DIR = Path.home() / "Downloads"
JPEG_SUFFIXES = {".jpg", ".jpeg"}
IMAGE_COUNT = 10
LONG_SIDE_PX = 640
MIN_FILE_BYTES = 50_000
LABELS = [
    "pothole",
    "cracked road",
    "standing water",
    "drainage channel",
    "street light",
    "traffic sign",
]
GROUNDING_PROMPT = ". ".join(LABELS) + "."
GROUNDING_MODEL_ID = "IDEA-Research/grounding-dino-tiny"
DEFAULT_BOX_THRESHOLD = 0.30
DEFAULT_TEXT_THRESHOLD = 0.25
P90_QUANTILE_COUNT = 10
P90_INDEX = 8


def find_photos(photos_dir: Path | None) -> tuple[list[Path], str]:
    """Return IMAGE_COUNT JPEGs and a note saying where they came from."""
    if photos_dir is not None:
        source_dir, note = photos_dir, "user-supplied directory"
    elif DEMO_PHOTOS_DIR.is_dir():
        source_dir, note = DEMO_PHOTOS_DIR, "founder photos in public/demo/photos"
    else:
        source_dir, note = FALLBACK_PHOTOS_DIR, "FALLBACK local JPEGs (public/demo/photos missing)"
    candidates = sorted(
        path
        for path in source_dir.iterdir()
        if path.suffix.lower() in JPEG_SUFFIXES
        and path.stat().st_size >= MIN_FILE_BYTES
        and not path.stem.endswith(" 2")  # skip Finder duplicates
    )
    return candidates[:IMAGE_COUNT], f"{note}: {source_dir}"


def load_resized(path: Path) -> Image.Image:
    image = Image.open(path).convert("RGB")
    scale = LONG_SIDE_PX / max(image.size)
    new_size = (round(image.width * scale), round(image.height * scale))
    return image.resize(new_size, Image.Resampling.BILINEAR)


def sync(device: str) -> None:
    if device == "mps":
        torch.mps.synchronize()


def is_grounding_dino(model_id: str) -> bool:
    return "grounding-dino" in model_id


def threshold_kwargs(post_process, box_threshold: float, text_threshold: float) -> dict:
    """Pick the threshold argument names the installed transformers version accepts."""
    names = inspect.signature(post_process).parameters
    kwargs: dict = {}
    if "box_threshold" in names:
        kwargs["box_threshold"] = box_threshold
    elif "threshold" in names:
        kwargs["threshold"] = box_threshold
    if "text_threshold" in names:
        kwargs["text_threshold"] = text_threshold
    return kwargs


def detect(model, processor, model_id, image, device, box_threshold, text_threshold):
    target_sizes = [image.size[::-1]]
    if is_grounding_dino(model_id):
        inputs = processor(images=image, text=GROUNDING_PROMPT, return_tensors="pt").to(device)
        with torch.no_grad():
            outputs = model(**inputs)
        kwargs = threshold_kwargs(
            processor.post_process_grounded_object_detection, box_threshold, text_threshold
        )
        result = processor.post_process_grounded_object_detection(
            outputs, inputs.input_ids, target_sizes=target_sizes, **kwargs
        )[0]
        labels = result.get("text_labels") or result["labels"]
        return list(zip(labels, result["scores"].tolist()))
    inputs = processor(text=[LABELS], images=image, return_tensors="pt").to(device)
    with torch.no_grad():
        outputs = model(**inputs)
    result = processor.post_process_object_detection(
        outputs, threshold=box_threshold, target_sizes=torch.tensor(target_sizes)
    )[0]
    names = [LABELS[int(index)] for index in result["labels"]]
    return list(zip(names, result["scores"].tolist()))


def p90(values: list[float]) -> float:
    return statistics.quantiles(values, n=P90_QUANTILE_COUNT)[P90_INDEX]


def benchmark_device(model_id, device, images, box_threshold, text_threshold) -> None:
    processor = AutoProcessor.from_pretrained(model_id)
    model = AutoModelForZeroShotObjectDetection.from_pretrained(model_id).to(device).eval()
    detect(model, processor, model_id, images[0], device, box_threshold, text_threshold)
    sync(device)  # warm-up, excluded
    timings_ms: list[float] = []
    for image in images:
        start = time.perf_counter()
        found = detect(model, processor, model_id, image, device, box_threshold, text_threshold)
        sync(device)
        elapsed_ms = (time.perf_counter() - start) * 1000
        timings_ms.append(elapsed_ms)
        summary = ", ".join(f"{label} {score:.2f}" for label, score in found) or "none"
        print(f"  [{device}] image{len(timings_ms):02d} {elapsed_ms:7.0f} ms  {summary}")
    print(
        f"RESULT model={model_id} device={device} n={len(timings_ms)} "
        f"median={statistics.median(timings_ms):.0f} ms p90={p90(timings_ms):.0f} ms "
        f"min={min(timings_ms):.0f} max={max(timings_ms):.0f}"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", default=GROUNDING_MODEL_ID)
    parser.add_argument("--devices", nargs="+", default=["mps", "cpu"])
    parser.add_argument("--photos-dir", type=Path, default=None)
    parser.add_argument("--box-threshold", type=float, default=DEFAULT_BOX_THRESHOLD)
    parser.add_argument("--text-threshold", type=float, default=DEFAULT_TEXT_THRESHOLD)
    args = parser.parse_args()

    paths, note = find_photos(args.photos_dir)
    print(f"torch {torch.__version__}, mps available: {torch.backends.mps.is_available()}")
    print(f"images ({len(paths)}): {note}")
    for index, path in enumerate(paths, start=1):
        print(f"  image{index:02d} = {path.name}")
    print(f"thresholds: box={args.box_threshold} text={args.text_threshold}")
    images = [load_resized(path) for path in paths]
    for device in args.devices:
        benchmark_device(args.model, device, images, args.box_threshold, args.text_threshold)


if __name__ == "__main__":
    main()

