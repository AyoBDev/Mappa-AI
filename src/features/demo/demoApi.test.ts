import { describe, expect, it, vi } from "vitest";
import { demoPhotoUrl, fetchDemoPhoto, isMapFilePresent, listDemoPhotos } from "./demoApi";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("listDemoPhotos", () => {
  it("asks the server which demo photos exist", async () => {
    const fetchFn = vi.fn().mockResolvedValue(json({ photos: ["images 1.jpeg"] }));
    expect(await listDemoPhotos(fetchFn)).toEqual(["images 1.jpeg"]);
    expect(fetchFn).toHaveBeenCalledWith("/api/demo/photos", undefined);
  });
});

describe("fetchDemoPhoto", () => {
  it("reads the photo the app serves, with its name made safe for a URL", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response("jpeg", { status: 200 }));
    const blob = await fetchDemoPhoto("images 1.jpeg", fetchFn);
    expect(demoPhotoUrl("images 1.jpeg")).toBe("/demo/photos/images%201.jpeg");
    expect(fetchFn).toHaveBeenCalledWith("/demo/photos/images%201.jpeg");
    expect(await blob.text()).toBe("jpeg");
  });

  it("throws when the photo cannot be read", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response("nope", { status: 404 }));
    await expect(fetchDemoPhoto("x.jpg", fetchFn)).rejects.toThrow();
  });
});

describe("isMapFilePresent", () => {
  const answer = (init: { ok?: boolean; contentType?: string }) =>
    vi.fn(async () => ({
      ok: init.ok ?? true,
      headers: new Headers({ "content-type": init.contentType ?? "application/octet-stream" }),
    })) as unknown as typeof fetch;

  it("is true for a served binary file", async () => {
    const fetchFn = answer({});
    expect(await isMapFilePresent(fetchFn)).toBe(true);
    expect(fetchFn).toHaveBeenCalledWith("/maps/ilorin.pmtiles", { method: "HEAD" });
  });

  it("is false when the file is missing", async () => {
    expect(await isMapFilePresent(answer({ ok: false }))).toBe(false);
  });

  it("is false when the dev server answers with the app's HTML page", async () => {
    expect(await isMapFilePresent(answer({ contentType: "text/html" }))).toBe(false);
  });

  it("is false when the server cannot be reached", async () => {
    const failing = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    expect(await isMapFilePresent(failing)).toBe(false);
  });
});
