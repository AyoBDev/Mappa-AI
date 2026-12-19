import { describe, expect, it } from "vitest";
import { mapBBoxToCanvas } from "./bboxMapping";

const FULL_FRAME = { x: 0, y: 0, width: 1, height: 1 };

describe("mapBBoxToCanvas", () => {
  it("maps a full-frame box onto the whole canvas when the shapes match", () => {
    expect(mapBBoxToCanvas(FULL_FRAME, 640, 360, 1280, 720)).toEqual({ x: 0, y: 0, width: 1280, height: 720 });
  });

  it("puts a wide frame in the middle of a tall canvas, with bars above and below", () => {
    // 640x360 frame in a 400x400 canvas: content is 400 wide and 225 tall, centred vertically.
    const mapped = mapBBoxToCanvas(FULL_FRAME, 640, 360, 400, 400);

    expect(mapped.x).toBeCloseTo(0);
    expect(mapped.y).toBeCloseTo(87.5);
    expect(mapped.width).toBeCloseTo(400);
    expect(mapped.height).toBeCloseTo(225);
  });

  it("puts a tall frame in the middle of a wide canvas, with bars left and right", () => {
    // 360x640 frame in a 400x400 canvas: content is 225 wide and 400 tall, centred horizontally.
    const mapped = mapBBoxToCanvas(FULL_FRAME, 360, 640, 400, 400);

    expect(mapped.x).toBeCloseTo(87.5);
    expect(mapped.y).toBeCloseTo(0);
    expect(mapped.width).toBeCloseTo(225);
    expect(mapped.height).toBeCloseTo(400);
  });

  it("scales and offsets a box inside the content area", () => {
    // Content area is 400x225 at y=87.5; the box covers its right-hand quarter, top half.
    const mapped = mapBBoxToCanvas({ x: 0.75, y: 0, width: 0.25, height: 0.5 }, 640, 360, 400, 400);

    expect(mapped.x).toBeCloseTo(300);
    expect(mapped.y).toBeCloseTo(87.5);
    expect(mapped.width).toBeCloseTo(100);
    expect(mapped.height).toBeCloseTo(112.5);
  });

  it.each([
    ["x below 0", { x: -0.1, y: 0, width: 0.5, height: 0.5 }],
    ["y above 1", { x: 0, y: 1.2, width: 0.5, height: 0.5 }],
    ["width above 1", { x: 0, y: 0, width: 1.5, height: 0.5 }],
    ["height below 0", { x: 0, y: 0, width: 0.5, height: -0.2 }],
    ["a value that is not a number", { x: Number.NaN, y: 0, width: 0.5, height: 0.5 }],
  ])("rejects a box with %s", (_name, bbox) => {
    expect(() => mapBBoxToCanvas(bbox, 640, 360, 400, 400)).toThrow(RangeError);
  });

  it("rejects a frame or canvas with no size", () => {
    expect(() => mapBBoxToCanvas(FULL_FRAME, 0, 360, 400, 400)).toThrow(RangeError);
    expect(() => mapBBoxToCanvas(FULL_FRAME, 640, 360, 0, 400)).toThrow(RangeError);
  });
});
