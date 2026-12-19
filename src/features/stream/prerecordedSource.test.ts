import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPrerecordedSource, isClipAvailable, PRERECORDED_CLIP_URL } from "./prerecordedSource";
import type { StreamStatus } from "./videoSource";

let playMock: ReturnType<typeof vi.fn<() => Promise<void>>>;
let pauseMock: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => {
  // jsdom does not implement media playback.
  playMock = vi.fn<() => Promise<void>>(async () => undefined);
  pauseMock = vi.fn<() => void>();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(playMock);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(pauseMock);
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

function collectStatuses(source: ReturnType<typeof createPrerecordedSource>) {
  const statuses: StreamStatus[] = [];
  source.onStatusChange((status) => statuses.push(status));
  return statuses;
}

describe("the prerecorded clip source", () => {
  it("is a prerecorded source that has not started", () => {
    const source = createPrerecordedSource();
    expect(source.kind).toBe("prerecorded");
    expect(source.status).toBe("idle");
  });

  it("gives the sampler a muted, looping, inline video of the demo clip", () => {
    const element = createPrerecordedSource().getFrameElement() as HTMLVideoElement;
    expect(element.tagName).toBe("VIDEO");
    expect(element.muted).toBe(true);
    expect(element.loop).toBe(true);
    expect(element.playsInline).toBe(true);
    expect(element.getAttribute("src")).toBe(PRERECORDED_CLIP_URL);
    expect(PRERECORDED_CLIP_URL).toBe("/demo/clip.mp4");
  });

  it("reports connecting at start and connected once the clip is playing", async () => {
    const source = createPrerecordedSource();
    const statuses = collectStatuses(source);

    await source.start();
    expect(playMock).toHaveBeenCalledOnce();
    expect(statuses).toEqual(["connecting"]);

    (source.getFrameElement() as HTMLVideoElement).dispatchEvent(new Event("playing"));
    expect(statuses).toEqual(["connecting", "connected"]);
    expect(source.status).toBe("connected");
  });

  it("reports offline when the clip cannot be played", async () => {
    const source = createPrerecordedSource();
    const statuses = collectStatuses(source);
    await source.start();

    (source.getFrameElement() as HTMLVideoElement).dispatchEvent(new Event("error"));

    expect(statuses).toEqual(["connecting", "offline"]);
  });

  it("reports offline when the browser refuses to start playback", async () => {
    playMock.mockRejectedValueOnce(new DOMException("not allowed", "NotAllowedError"));
    const source = createPrerecordedSource();
    const statuses = collectStatuses(source);

    await source.start();

    expect(statuses).toEqual(["connecting", "offline"]);
  });

  it("stops: pauses the clip, drops it and reports stopped", async () => {
    const source = createPrerecordedSource();
    const statuses = collectStatuses(source);
    await source.start();

    source.stop();

    expect(pauseMock).toHaveBeenCalled();
    expect((source.getFrameElement() as HTMLVideoElement).getAttribute("src")).toBeNull();
    expect(statuses.at(-1)).toBe("stopped");
  });

  it("no longer reports anything after the listener is removed", async () => {
    const source = createPrerecordedSource();
    const statuses: StreamStatus[] = [];
    const unsubscribe = source.onStatusChange((status) => statuses.push(status));
    unsubscribe();

    await source.start();

    expect(statuses).toEqual([]);
  });
});

describe("is the clip available", () => {
  const answer = (init: { ok?: boolean; contentType?: string | null }) =>
    vi.fn(async () => ({
      ok: init.ok ?? true,
      headers: new Headers(init.contentType === null ? {} : { "content-type": init.contentType ?? "video/mp4" }),
    })) as unknown as typeof fetch;

  it("is true for a video file", async () => {
    expect(await isClipAvailable(answer({ contentType: "video/mp4" }))).toBe(true);
  });

  it("asks only for the headers of the clip", async () => {
    const fetchMock = answer({});
    await isClipAvailable(fetchMock);
    expect(fetchMock).toHaveBeenCalledWith("/demo/clip.mp4", { method: "HEAD" });
  });

  it("is false when the file is missing", async () => {
    expect(await isClipAvailable(answer({ ok: false }))).toBe(false);
  });

  it("is false when the dev server answers a missing file with the app's HTML page", async () => {
    expect(await isClipAvailable(answer({ contentType: "text/html" }))).toBe(false);
  });

  it("is false when the answer names no type", async () => {
    expect(await isClipAvailable(answer({ contentType: null }))).toBe(false);
  });

  it("is false when the server cannot be reached", async () => {
    const failing = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    expect(await isClipAvailable(failing)).toBe(false);
  });
});
