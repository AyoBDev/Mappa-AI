import { describe, expect, it } from "vitest";

// Proves the vitest harness runs. Real tests arrive test-first in Block B onwards.
describe("test harness", () => {
  it("runs", () => {
    expect(true).toBe(true);
  });
});
