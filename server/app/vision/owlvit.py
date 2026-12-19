"""OWL-ViT fallback (google/owlvit-base-patch32). Same interface as Grounding DINO.

Not the chosen model (Block A: Grounding DINO tiny met the latency rule). Kept as the fallback
selectable with VISION_PROVIDER=owlvit and VISION_MODEL_ID=google/owlvit-base-patch32.
OWL-ViT returns an index into the prompt list, so the phrase it returns is always a full prompt.
"""

from __future__ import annotations

from PIL import Image

from app.schemas import PromptSpec
from app.vision.adapter import RawDetection
from app.vision.loading import TransformersAdapter, normalise_box


class OwlVitAdapter(TransformersAdapter):
    provider = "owlvit"

    def resolve_model_classes(self) -> None:
        import torch
        from transformers import OwlViTForObjectDetection, OwlViTProcessor

        self._torch = torch
        self._processor_class = OwlViTProcessor
        self._model_class = OwlViTForObjectDetection

    def load(self) -> None:
        model_id = self.settings.vision_model_id
        self.processor = self._processor_class.from_pretrained(model_id)
        self.model = self._model_class.from_pretrained(model_id).to(self.compute_device)
        self.model.eval()

    def detect(self, image: Image.Image, prompts: list[PromptSpec]) -> list[RawDetection]:
        torch = self._torch
        phrases = [prompt.phrase.lower() for prompt in prompts]
        inputs = self.processor(text=[phrases], images=image, return_tensors="pt").to(self.compute_device)
        with torch.no_grad():
            outputs = self.model(**inputs)
        self.synchronise()
        result = self.processor.post_process_object_detection(
            outputs,
            threshold=self.settings.box_threshold,
            target_sizes=torch.tensor([image.size[::-1]]),
        )[0]
        width, height = image.size
        detections: list[RawDetection] = []
        for index, score, box in zip(result["labels"].tolist(), result["scores"].tolist(), result["boxes"].tolist()):
            x, y, box_width, box_height = normalise_box(*box, width, height)
            detections.append(
                RawDetection(phrase=phrases[index], score=score, x=x, y=y, width=box_width, height=box_height)
            )
        return detections
