import { describe, expect, it, vi } from "vitest";
import { jsonResponse, makeDetail, makeDomainView, makeObservation, makeReviewAction } from "@/test/fixtures";
import { ApiDataSource } from "./dataSource.api";
import { ApiError, ResponseValidationError } from "./api";

function sourceReturning(body: unknown, status = 200) {
  const fetchFn = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => jsonResponse(body, status));
  return { source: new ApiDataSource(fetchFn as unknown as typeof fetch), fetchFn };
}

function sourceFailing(response: () => Response | Promise<Response>) {
  return new ApiDataSource(vi.fn(async () => response()) as unknown as typeof fetch);
}

describe("ApiDataSource: valid responses", () => {
  it("is a live data source", () => {
    expect(sourceReturning([]).source.mode).toBe("live");
  });

  it("parses an observation list into typed objects and sends the query", async () => {
    const { source, fetchFn } = sourceReturning([makeObservation()]);
    const list = await source.listObservations({ includeSynthetic: true, limit: 50 });
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe("D-001");
    expect(list[0].isSynthetic).toBe(true);
    const url = String(fetchFn.mock.calls[0][0]);
    expect(url).toContain("/api/observations?");
    expect(url).toContain("includeSynthetic=true");
    expect(url).toContain("limit=50");
  });

  it("parses an observation detail with review history", async () => {
    const { source } = sourceReturning(makeDetail({ reviewHistory: [makeReviewAction()] }));
    const result = await source.getObservation("D-001");
    expect(result.reviewHistory[0].newState).toBe("confirmed");
  });

  it("posts a review and parses the result", async () => {
    const { source, fetchFn } = sourceReturning({ id: "D-001", reviewState: "confirmed" });
    const result = await source.review("D-001", { action: "confirm", note: "ok" });
    expect(result).toEqual({ id: "D-001", reviewState: "confirmed" });
    const [url, init] = fetchFn.mock.calls[0];
    expect(String(url)).toBe("/api/observations/D-001/review");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ action: "confirm", note: "ok" });
  });

  it("parses a domain view and asks for the domain in the query", async () => {
    const { source, fetchFn } = sourceReturning(makeDomainView({ domain: "insurance", cannotConclude: ["d"] }));
    expect((await source.getDomainView("D-001", "insurance")).cannotConclude).toEqual(["d"]);
    expect(String(fetchFn.mock.calls[0][0])).toBe("/api/observations/D-001/domain-view?domain=insurance");
  });

  it("parses the ask response", async () => {
    const body = { answer: "x", intent: "session_summary", observationIds: ["D-001"], inferenceIds: [], limitations: ["l"] };
    const { source, fetchFn } = sourceReturning(body);
    const result = await source.ask({ domainPackId: "government", question: "What?" });
    expect(result.observationIds).toEqual(["D-001"]);
    expect(JSON.parse(String(fetchFn.mock.calls[0][1]?.body))).toEqual({ domainPackId: "government", question: "What?" });
  });

  it("builds the evidence url from an evidence id", () => {
    expect(sourceReturning([]).source.evidenceUrl("E-D-001")).toBe("/api/evidence/E-D-001");
  });
});

describe("ApiDataSource: failures", () => {
  it("rejects a malformed response with a typed validation error", async () => {
    const { source } = sourceReturning([{ ...makeObservation(), reviewState: "maybe" }]);
    const failure = await source.listObservations({}).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ResponseValidationError);
    expect((failure as ResponseValidationError).path).toBe("/api/observations");
  });

  it("rejects a response that is not an array when a list is expected", async () => {
    const { source } = sourceReturning({ items: [] });
    await expect(source.listObservations({})).rejects.toBeInstanceOf(ResponseValidationError);
  });

  it("turns an API error body into a typed error with the request id", async () => {
    const body = { error: { code: "not_found", message: "No such observation.", requestId: "req-1" } };
    const { source } = sourceReturning(body, 404);
    const failure = await source.getObservation("nope").catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ApiError);
    expect(failure).toMatchObject({ code: "not_found", message: "No such observation.", requestId: "req-1", status: 404 });
  });

  it("turns a non-JSON failure into a typed error", async () => {
    const source = sourceFailing(() => new Response("<html>bad gateway</html>", { status: 502 }));
    const failure = await source.listObservations({}).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ApiError);
    expect(failure).toMatchObject({ code: "http_502", status: 502 });
  });

  it("turns a network failure into a typed error", async () => {
    const source = sourceFailing(() => {
      throw new TypeError("Failed to fetch");
    });
    await expect(source.listObservations({})).rejects.toMatchObject({ code: "network_error", status: 0 });
  });
});
