import { describe, expect, it } from "vitest";
import { parseManualLocation } from "./manualLocation";

describe("parseManualLocation", () => {
  it("is fine to leave both boxes empty: the observation is saved without a location", () => {
    expect(parseManualLocation("", "")).toEqual({ kind: "none" });
    expect(parseManualLocation("  ", " ")).toEqual({ kind: "none" });
  });

  it("reads a latitude and a longitude", () => {
    expect(parseManualLocation("8.4966", "4.5421")).toEqual({ kind: "place", location: { latitude: 8.4966, longitude: 4.5421 } });
  });

  it("needs both or neither", () => {
    expect(parseManualLocation("8.4966", "")).toEqual({ kind: "invalid", reason: "Enter both latitude and longitude, or leave both empty." });
    expect(parseManualLocation("", "4.5")).toEqual({ kind: "invalid", reason: "Enter both latitude and longitude, or leave both empty." });
  });

  it("rejects text and out-of-range numbers with a reason", () => {
    expect(parseManualLocation("north", "4.5")).toEqual({ kind: "invalid", reason: "Latitude must be a number between -90 and 90." });
    expect(parseManualLocation("91", "4.5")).toEqual({ kind: "invalid", reason: "Latitude must be a number between -90 and 90." });
    expect(parseManualLocation("8.5", "181")).toEqual({ kind: "invalid", reason: "Longitude must be a number between -180 and 180." });
  });
});
