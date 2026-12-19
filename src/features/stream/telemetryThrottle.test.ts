import { describe, expect, it } from "vitest";
import { distanceMetres, shouldSend, type SentFix } from "./telemetryThrottle";

const START = 1_000_000;
const lastSent: SentFix = { latitude: 8.4966, longitude: 4.5421, sentAtMs: START };

/** 0.0001 degrees of latitude is about 11 m; 0.00008 is about 9 m. */
const ABOUT_ELEVEN_METRES = 0.0001;
const ABOUT_NINE_METRES = 0.00008;

describe("shouldSend", () => {
  it("sends the first fix", () => {
    expect(shouldSend(null, { latitude: 8.4966, longitude: 4.5421 }, START)).toBe(true);
  });

  it("holds a fix at the same place for less than 5 seconds", () => {
    expect(shouldSend(lastSent, lastSent, START + 4_999)).toBe(false);
  });

  it("sends once 5 seconds have passed, even without moving", () => {
    expect(shouldSend(lastSent, lastSent, START + 5_000)).toBe(true);
  });

  it("sends sooner when the phone moved more than 10 metres", () => {
    const moved = { latitude: lastSent.latitude + ABOUT_ELEVEN_METRES, longitude: lastSent.longitude };
    expect(shouldSend(lastSent, moved, START + 1_000)).toBe(true);
  });

  it("holds a fix that moved less than 10 metres inside 5 seconds", () => {
    const nudged = { latitude: lastSent.latitude + ABOUT_NINE_METRES, longitude: lastSent.longitude };
    expect(shouldSend(lastSent, nudged, START + 1_000)).toBe(false);
  });

  it("measures movement east-west as well as north-south", () => {
    const moved = { latitude: lastSent.latitude, longitude: lastSent.longitude + ABOUT_ELEVEN_METRES };
    expect(shouldSend(lastSent, moved, START + 1_000)).toBe(true);
  });
});

describe("distanceMetres", () => {
  it("is zero for the same point", () => {
    expect(distanceMetres(lastSent, lastSent)).toBe(0);
  });

  it("is about 111 km for one degree of latitude", () => {
    const north = { latitude: lastSent.latitude + 1, longitude: lastSent.longitude };
    expect(distanceMetres(lastSent, north)).toBeGreaterThan(110_000);
    expect(distanceMetres(lastSent, north)).toBeLessThan(112_000);
  });
});
