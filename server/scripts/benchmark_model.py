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

from app.domain.road_users import load_road_user_prompts
from app.vision.grounding_dino import build_text_prompt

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


def detect(model, processor, model_id, image, device, box_threshold, text_threshold, text_prompt=GROUNDING_PROMPT):
    target_sizes = [image.size[::-1]]
    if is_grounding_dino(model_id):
        inputs = processor(images=image, text=text_prompt, return_tensors="pt").to(device)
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


ROAD_USER_WORDS = {"person", "car", "truck", "bus", "motorcycle", "tricycle"}


def pack_spans(found) -> set[str]:
    """The detected spans that are not road users, for comparing a pack-only run with a combined run."""
    return {label.strip().lower() for label, _ in found if label.strip().lower() not in ROAD_USER_WORDS}


def compare_road_user_prompts(model_id, device, images, box_threshold, text_threshold) -> None:
    """--with-road-users: time pack prompts alone vs pack + road users, and check pack boxes survive."""
    processor = AutoProcessor.from_pretrained(model_id)
    model = AutoModelForZeroShotObjectDetection.from_pretrained(model_id).to(device).eval()
    pack_prompt = GROUNDING_PROMPT
    road_phrases = [prompt.phrase for prompt in load_road_user_prompts()]
    combined_prompt = ". ".join(LABELS + road_phrases) + "."
    print(f"combined phrases: {len(LABELS) + len(road_phrases)}  (app prompt format check: {build_text_prompt([]) == '.'})")
    detect(model, processor, model_id, images[0], device, box_threshold, text_threshold, combined_prompt)
    sync(device)  # warm-up, excluded
    pack_ms: list[float] = []
    combined_ms: list[float] = []
    lost: list[str] = []
    for index, image in enumerate(images, start=1):
        runs = {}
        for name, prompt in (("pack", pack_prompt), ("combined", combined_prompt)):
            start = time.perf_counter()
            found = detect(model, processor, model_id, image, device, box_threshold, text_threshold, prompt)
            sync(device)
            runs[name] = (found, (time.perf_counter() - start) * 1000)
        pack_ms.append(runs["pack"][1])
        combined_ms.append(runs["combined"][1])
        missing = pack_spans(runs["pack"][0]) - pack_spans(runs["combined"][0])
        lost.extend(f"image{index:02d}:{span}" for span in sorted(missing))
        road = ", ".join(f"{label} {score:.2f}" for label, score in runs["combined"][0] if label.strip().lower() in ROAD_USER_WORDS)
        print(
            f"  image{index:02d} pack {runs['pack'][1]:6.0f} ms | combined {runs['combined'][1]:6.0f} ms | "
            f"pack spans lost: {sorted(missing) or 'none'} | road users: {road or 'none'}"
        )
    print(
        f"RESULT road-users model={model_id} device={device} n={len(images)} "
        f"pack median={statistics.median(pack_ms):.0f} ms p90={p90(pack_ms):.0f} ms | "
        f"combined median={statistics.median(combined_ms):.0f} ms p90={p90(combined_ms):.0f} ms | "
        f"pack spans lost in combined: {len(lost)} {lost}"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", default=GROUNDING_MODEL_ID)
    parser.add_argument("--devices", nargs="+", default=["mps", "cpu"])
    parser.add_argument("--photos-dir", type=Path, default=None)
    parser.add_argument("--box-threshold", type=float, default=DEFAULT_BOX_THRESHOLD)
    parser.add_argument(
        "--with-road-users",
        action="store_true",
        help="compare the pack prompts alone with pack + road-user prompts (Block E2)",
    )
    parser.add_argument("--text-threshold", type=float, default=DEFAULT_TEXT_THRESHOLD)
    args = parser.parse_args()

    paths, note = find_photos(args.photos_dir)
    print(f"torch {torch.__version__}, mps available: {torch.backends.mps.is_available()}")
    print(f"images ({len(paths)}): {note}")
    for index, path in enumerate(paths, start=1):
        print(f"  image{index:02d} = {path.name}")
    print(f"thresholds: box={args.box_threshold} text={args.text_threshold}")
    images = [load_resized(path) for path in paths]
    if args.with_road_users:
        for device in args.devices:
            compare_road_user_prompts(args.model, device, images, args.box_threshold, args.text_threshold)
        return
    for device in args.devices:
        benchmark_device(args.model, device, images, args.box_threshold, args.text_threshold)


if __name__ == "__main__":
    main()

