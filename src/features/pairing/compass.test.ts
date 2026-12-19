import { describe, expect, it } from "vitest";
import { compassPoint, headingText } from "./compass";

describe("compassPoint", () => {
  it.each([
    [0, "N"],
    [44, "NE"],
    [90, "E"],
    [142, "SE"],
    [180, "S"],
    [225, "SW"],
    [270, "W"],
    [315, "NW"],
    [359, "N"],
  ])("%i degrees is %s", (degrees, point) => {
    expect(compassPoint(degrees)).toBe(point);
  });
});

describe("headingText", () => {
  it("shows whole degrees with the compass point", () => {
    expect(headingText(142.4)).toBe("142° SE");
  });

  it("shows a dash when the phone gave no heading", () => {
    expect(headingText(null)).toBe("—");
  });

  it("wraps a negative or over-range reading into 0 to 359", () => {
    expect(headingText(-10)).toBe("350° N");
    expect(headingText(361)).toBe("1° N");
  });
});
