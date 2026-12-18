import { describe, expect, it } from "vitest";
import { describeDevice } from "./describeDevice";

describe("describeDevice", () => {
  it("names an Android Chrome phone without its model or version", () => {
    const userAgent =
      "Mozilla/5.0 (Linux; Android 13; SM-G781B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
    expect(describeDevice(userAgent)).toBe("Android phone · Chrome");
  });

  it("names an iPhone Safari", () => {
    const userAgent =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
    expect(describeDevice(userAgent)).toBe("iPhone · Safari");
  });

  it("falls back to a generic label", () => {
    expect(describeDevice("something unknown")).toBe("Phone · Browser");
  });
});
