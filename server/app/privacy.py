"""Privacy helpers for saved evidence (CORE section 2, rule 9).

`observations_service` calls `blur_regions` on every `person_present` box before an evidence frame
is written to disk and its SHA-256 is computed.
"""

from __future__ import annotations

from PIL import Image, ImageFilter

from app.schemas import BBox

PERSON_CLASS_KEY = "person_present"
BLUR_PADDING_FRACTION = 0.10
# Strong enough that faces and clothing cannot be made out at the 640 px working size.
BLUR_RADIUS_PX = 12


def padded_pixel_box(box: BBox, frame_size: tuple[int, int]) -> tuple[int, int, int, int] | None:
    """The box in pixels, padded by 10 % of its size each side, clamped to the frame.

    Returns None when nothing of the box lies inside the frame.
    """
    frame_width, frame_height = frame_size
    pad_x = box.width * BLUR_PADDING_FRACTION
    pad_y = box.height * BLUR_PADDING_FRACTION
    left = max(0, round((box.x - pad_x) * frame_width))
    top = max(0, round((box.y - pad_y) * frame_height))
    right = min(frame_width, round((box.x + box.width + pad_x) * frame_width))
    bottom = min(frame_height, round((box.y + box.height + pad_y) * frame_height))
    if right <= left or bottom <= top:
        return None
    return left, top, right, bottom


def blur_regions(image: Image.Image, boxes: list[BBox]) -> Image.Image:
    """A copy of `image` with a strong Gaussian blur inside each normalised box. Pure."""
    result = image.copy()
    for box in boxes:
        region = padded_pixel_box(box, image.size)
        if region is None:
            continue
        blurred = result.crop(region).filter(ImageFilter.GaussianBlur(BLUR_RADIUS_PX))
        result.paste(blurred, region)
    return result
