"""Grounding DINO (IDEA-Research/grounding-dino-tiny) through transformers 5.27.1.

Block A facts: the box threshold argument is `threshold` (not `box_threshold`), the labels to
read are `text_labels` (not `labels`), and the model returns the matched text span ("road",
"water", sometimes ""), not the full prompt phrase. Mapping spans back to prompts happens in
app.vision.labels, not here: this adapter returns the span as the phrase.
"""

from __future__ import annotations

from PIL import Image

from app.schemas import PromptSpec
from app.vision.adapter import RawDetection
from app.vision.loading import TransformersAdapter, normalise_box

PROMPT_SEPARATOR = ". "


def build_text_prompt(prompts: list[PromptSpec]) -> str:
    """Grounding DINO wants lower-case phrases separated by full stops: "pothole. street light." """
    return PROMPT_SEPARATOR.join(prompt.phrase.lower() for prompt in prompts) + "."


class GroundingDinoAdapter(TransformersAdapter):
    provider = "grounding_dino"

    def resolve_model_classes(self) -> None:
        import torch
        from transformers import AutoModelForZeroShotObjectDetection, AutoProcessor

        self._torch = torch
        self._processor_class = AutoProcessor
        self._model_class = AutoModelForZeroShotObjectDetection

    def load(self) -> None:
        model_id = self.settings.vision_model_id
        self.processor = self._processor_class.from_pretrained(model_id)
        self.model = self._model_class.from_pretrained(model_id).to(self.compute_device)
        self.model.eval()

    def detect(self, image: Image.Image, prompts: list[PromptSpec]) -> list[RawDetection]:
        torch = self._torch
        inputs = self.processor(
            images=image, text=build_text_prompt(prompts), return_tensors="pt"
        ).to(self.compute_device)
        with torch.no_grad():
            outputs = self.model(**inputs)
        self.synchronise()
        result = self.processor.post_process_grounded_object_detection(
            outputs,
            inputs.input_ids,
            threshold=self.settings.box_threshold,
            text_threshold=self.settings.text_threshold,
            target_sizes=[image.size[::-1]],
        )[0]
        width, height = image.size
        detections: list[RawDetection] = []
        for span, score, box in zip(result["text_labels"], result["scores"].tolist(), result["boxes"].tolist()):
            x, y, box_width, box_height = normalise_box(*box, width, height)
            detections.append(RawDetection(phrase=span, score=score, x=x, y=y, width=box_width, height=box_height))
        return detections
