import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requestScreenWakeLock } from "./wakeLock";

function installWakeLock() {
  const sentinel = { release: vi.fn(async () => {}) };
  const request = vi.fn(async () => sentinel);
  Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true });
  return { request, sentinel };
}

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
}

const releasers: (() => void)[] = [];

/** Starts a wake lock and remembers how to release it, so listeners never leak between tests. */
function start() {
  const release = requestScreenWakeLock();
  releasers.push(release);
  return release;
}

beforeEach(() => setVisibility("visible"));
afterEach(() => {
  releasers.splice(0).forEach((release) => release());
  Reflect.deleteProperty(navigator, "wakeLock");
});

describe("requestScreenWakeLock", () => {
  it("asks to keep the screen on", () => {
    const { request } = installWakeLock();

    start();

    expect(request).toHaveBeenCalledWith("screen");
  });

  it("asks again when the page becomes visible again, because the browser drops the lock when hidden", async () => {
    const { request } = installWakeLock();
    start();
    await Promise.resolve();

    setVisibility("hidden");
    setVisibility("visible");

    expect(request).toHaveBeenCalledTimes(2);
  });

  it("does not ask while the page is hidden", () => {
    const { request } = installWakeLock();
    setVisibility("hidden");

    start();

    expect(request).not.toHaveBeenCalled();
  });

  it("releases the lock and stops listening when released", async () => {
    const { request, sentinel } = installWakeLock();
    const release = start();
    await Promise.resolve();
    await Promise.resolve();

    release();
    setVisibility("hidden");
    setVisibility("visible");

    expect(sentinel.release).toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("does nothing, without error, when the browser has no wake lock", () => {
    expect(() => start()()).not.toThrow();
  });

  it("ignores a refused request", async () => {
    Object.defineProperty(navigator, "wakeLock", {
      value: { request: vi.fn(async () => { throw new DOMException("denied", "NotAllowedError"); }) },
      configurable: true,
    });

    expect(() => start()).not.toThrow();
    await Promise.resolve();
  });
});
