import { describe, expect, it } from "vitest";
import { makeDetection } from "@/test/fakeVision";
import { buildDetectionStrip, MAX_STRIP_ITEMS } from "./stripItems";

describe("buildDetectionStrip", () => {
  it("sorts by model score, highest first, and numbers them DET-1, DET-2", () => {
    const strip = buildDetectionStrip([
      makeDetection({ detectionId: "a", label: "road (unclassified)", score: 0.44 }),
      makeDetection({ detectionId: "b", label: "possible pothole", score: 0.43 }),
      makeDetection({ detectionId: "c", label: "person", score: 0.78 }),
    ]);
    expect(strip.items.map((item) => [item.id, item.name, item.scoreText])).toEqual([
      ["c", "DET-1", "score 0.78"],
      ["a", "DET-2", "score 0.44"],
      ["b", "DET-3", "score 0.43"],
    ]);
    expect(strip.items.map((item) => item.label)).toEqual(["person", "road (unclassified)", "possible pothole"]);
    expect(strip.hiddenCount).toBe(0);
  });

  it("shows at most six and counts the rest", () => {
    const detections = Array.from({ length: 9 }, (_, index) => makeDetection({ detectionId: `d${index}`, score: 0.3 + index / 100 }));
    const strip = buildDetectionStrip(detections);
    expect(MAX_STRIP_ITEMS).toBe(6);
    expect(strip.items).toHaveLength(6);
    expect(strip.hiddenCount).toBe(3);
    // The six shown are the six best.
    expect(strip.items[0].id).toBe("d8");
  });

  it("does not change the order of the list it was given", () => {
    const detections = [makeDetection({ detectionId: "a", score: 0.3 }), makeDetection({ detectionId: "b", score: 0.9 })];
    buildDetectionStrip(detections);
    expect(detections.map((detection) => detection.detectionId)).toEqual(["a", "b"]);
  });

  it("is empty for no detections", () => {
    expect(buildDetectionStrip([])).toEqual({ items: [], hiddenCount: 0 });
  });
});
