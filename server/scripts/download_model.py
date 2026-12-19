"""Download the vision models into the local Hugging Face cache.

Run once while online. After that the app runs with HF_HUB_OFFLINE=1, and
running this script again with that variable set proves the cache is complete.
"""

import os

from transformers import AutoModelForZeroShotObjectDetection, AutoProcessor

PRIMARY_MODEL_ID = "IDEA-Research/grounding-dino-tiny"
FALLBACK_MODEL_ID = "google/owlvit-base-patch32"
MODEL_IDS = (PRIMARY_MODEL_ID, FALLBACK_MODEL_ID)


def cache_model(model_id: str) -> None:
    AutoProcessor.from_pretrained(model_id)
    AutoModelForZeroShotObjectDetection.from_pretrained(model_id)
    print(f"cached: {model_id}")


def print_licence(model_id: str) -> None:
    """Licence as declared on the model card, for THIRD_PARTY_NOTICES.md."""
    if os.environ.get("HF_HUB_OFFLINE") == "1":
        return
    from huggingface_hub import model_info

    card = model_info(model_id).card_data
    licence = card.get("license") if card else None
    print(f"licence: {model_id} -> {licence or 'not declared on the model card'}")


if __name__ == "__main__":
    for model_id in MODEL_IDS:
        cache_model(model_id)
        print_licence(model_id)
