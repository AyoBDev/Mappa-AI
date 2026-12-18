"""blur_regions: person boxes are blurred before an evidence frame is written (CORE section 2, rule 9)."""

from PIL import Image, ImageChops

from app.privacy import BLUR_PADDING_FRACTION, blur_regions
from app.schemas import BBox

FRAME_SIZE = (200, 100)
STRIPE_WIDTH_PX = 2


def striped_image() -> Image.Image:
    """Black and white vertical stripes: a blur visibly changes them, flat colour would hide it."""
    image = Image.new("RGB", FRAME_SIZE, (0, 0, 0))
    for x in range(0, FRAME_SIZE[0], STRIPE_WIDTH_PX * 2):
        for stripe_x in range(x, min(x + STRIPE_WIDTH_PX, FRAME_SIZE[0])):
            for y in range(FRAME_SIZE[1]):
                image.putpixel((stripe_x, y), (255, 255, 255))
    return image


def box(x: float, y: float, width: float, height: float) -> BBox:
    return BBox(x=x, y=y, width=width, height=height)


def changed_pixels(before: Image.Image, after: Image.Image, region: tuple[int, int, int, int]) -> bool:
    difference = ImageChops.difference(before.crop(region), after.crop(region))
    return difference.getbbox() is not None


def test_an_empty_box_list_returns_an_identical_image() -> None:
    original = striped_image()

    result = blur_regions(original, [])

    assert ImageChops.difference(original, result).getbbox() is None


def test_pixels_inside_the_box_change() -> None:
    original = striped_image()

    result = blur_regions(original, [box(0.4, 0.3, 0.2, 0.4)])  # x 80..120, y 30..70

    assert changed_pixels(original, result, (85, 35, 115, 65))


def test_the_box_is_blurred_strongly_enough_to_hide_detail() -> None:
    original = striped_image()

    result = blur_regions(original, [box(0.4, 0.3, 0.2, 0.4)])

    inside = result.crop((95, 45, 105, 55))
    low, high = inside.convert("L").getextrema()
    assert high - low < 100  # the black/white stripes have been smeared towards grey


def test_the_blur_is_padded_by_ten_percent() -> None:
    assert BLUR_PADDING_FRACTION == 0.10
    original = striped_image()

    result = blur_regions(original, [box(0.4, 0.3, 0.2, 0.4)])  # box is 40 x 40 px; padding is 4 px

    assert changed_pixels(original, result, (77, 45, 80, 55))  # just left of the box, inside the padding
    assert changed_pixels(original, result, (80, 27, 120, 30))  # just above the box


def test_pixels_well_outside_the_padded_box_are_untouched() -> None:
    original = striped_image()

    result = blur_regions(original, [box(0.4, 0.3, 0.2, 0.4)])

    for outside in [(0, 0, 60, 100), (140, 0, 200, 100), (0, 0, 200, 20), (0, 80, 200, 100)]:
        assert not changed_pixels(original, result, outside), outside


def test_a_box_at_the_frame_edge_is_clamped_to_the_frame() -> None:
    original = striped_image()

    result = blur_regions(original, [box(0.9, 0.8, 0.3, 0.4)])  # runs past the right and bottom edges

    assert result.size == original.size
    assert changed_pixels(original, result, (185, 85, 200, 100))
    assert not changed_pixels(original, result, (0, 0, 150, 70))


def test_a_box_wholly_outside_the_frame_changes_nothing() -> None:
    original = striped_image()

    result = blur_regions(original, [box(1.0, 1.0, 0.0, 0.0)])

    assert ImageChops.difference(original, result).getbbox() is None


def test_several_boxes_are_all_blurred() -> None:
    original = striped_image()

    result = blur_regions(original, [box(0.1, 0.1, 0.1, 0.3), box(0.7, 0.5, 0.1, 0.3)])

    assert changed_pixels(original, result, (22, 15, 38, 35))
    assert changed_pixels(original, result, (142, 55, 158, 75))


def test_the_input_image_is_not_modified() -> None:
    original = striped_image()
    snapshot = original.copy()

    blur_regions(original, [box(0.4, 0.3, 0.2, 0.4)])

    assert ImageChops.difference(original, snapshot).getbbox() is None
