import { describe, expect, it, vi } from "vitest";
import { jsonResponse } from "@/test/fixtures";
import { ResponseValidationError } from "./api";
import { ApiDataSource } from "./dataSource.api";

function sourceReturning(body: unknown) {
  const fetchFn = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => jsonResponse(body));
  return { source: new ApiDataSource(fetchFn as unknown as typeof fetch), fetchFn };
}

const RULES = {
  modelId: "example/model",
  boxThreshold: 0.3,
  textThreshold: 0.25,
  roadUsers: [{ phrase: "person", classKey: "person_present", label: "person", matchTerms: ["person"] }],
};

describe("ApiDataSource: reference data for the Domain Packs page", () => {
  it("reads the questions Ask understands", async () => {
    const { source, fetchFn } = sourceReturning([{ intent: "needs_review", example: "Which observations need review?" }]);
    expect(await source.listAskIntents()).toEqual([{ intent: "needs_review", example: "Which observations need review?" }]);
    expect(String(fetchFn.mock.calls[0][0])).toBe("/api/ask/intents");
  });

  it("rejects an intent list without examples", async () => {
    const { source } = sourceReturning([{ intent: "needs_review" }]);
    await expect(source.listAskIntents()).rejects.toBeInstanceOf(ResponseValidationError);
  });

  it("reads the vision rules: model, thresholds and road users", async () => {
    const { source, fetchFn } = sourceReturning(RULES);
    expect(await source.getVisionRules()).toEqual(RULES);
    expect(String(fetchFn.mock.calls[0][0])).toBe("/api/vision/rules");
  });

  it("rejects vision rules with a text threshold that is not a number", async () => {
    const { source } = sourceReturning({ ...RULES, textThreshold: "0.25" });
    await expect(source.getVisionRules()).rejects.toBeInstanceOf(ResponseValidationError);
  });
});
