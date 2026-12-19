import { describe, expect, it } from "vitest";
import { framesPerSecond, transportChipText } from "./frameRate";

describe("framesPerSecond", () => {
  it("counts the frames that arrived in the last second and a half", () => {
    const now = 10_000;
    const arrivals = [8_000, 8_400, 9_000, 9_200, 9_400, 9_600, 9_800, 10_000];
    // 6 of the 8 arrivals are inside the 1500 ms window: 6 / 1.5 s.
    expect(framesPerSecond(arrivals, now)).toBe(4);
  });

  it("is null when too few frames arrived to measure (never a guess)", () => {
    expect(framesPerSecond([], 5_000)).toBeNull();
    expect(framesPerSecond([4_900], 5_000)).toBeNull();
    expect(framesPerSecond([1_000, 1_100, 1_200], 9_000)).toBeNull();
  });
});

describe("transportChipText", () => {
  it("shows WebRTC with the measured rate, rounded", () => {
    expect(transportChipText("webrtc", 17.4)).toBe("WebRTC · 17 fps");
  });

  it("shows only WebRTC while no rate has been measured", () => {
    expect(transportChipText("webrtc", null)).toBe("WebRTC");
  });

  it("has no chip for the prerecorded clip or the relay: their own label tag says what they are", () => {
    expect(transportChipText("prerecorded", 25)).toBeNull();
    expect(transportChipText("relay", 5)).toBeNull();
  });
});
