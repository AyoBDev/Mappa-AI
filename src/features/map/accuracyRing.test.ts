import { describe, expect, it } from "vitest";
import { metresToPixels } from "./accuracyRing";

describe("metresToPixels", () => {
  it("is about 78 km per pixel at zoom 0 on the equator, so 78 km is one pixel", () => {
    expect(metresToPixels(78_271.5, 0, 0)).toBeCloseTo(1, 1);
  });

  it("doubles with each zoom level", () => {
    const atZoom10 = metresToPixels(100, 8.5, 10);
    expect(metresToPixels(100, 8.5, 11)).toBeCloseTo(atZoom10 * 2, 5);
  });

  it("gets bigger away from the equator, where a metre covers more pixels", () => {
    expect(metresToPixels(100, 60, 10)).toBeGreaterThan(metresToPixels(100, 0, 10));
  });

  it("is about 8.5 pixels for 10 m at Ilorin at street zoom 16 (one pixel is about 1.18 m)", () => {
    expect(metresToPixels(10, 8.5, 16)).toBeGreaterThan(8);
    expect(metresToPixels(10, 8.5, 16)).toBeLessThan(9);
  });
});
