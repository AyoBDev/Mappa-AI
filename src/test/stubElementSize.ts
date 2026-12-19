import { vi } from "vitest";

/**
 * jsdom has no layout, so every element measures 0 x 0 and no detection box would be drawn.
 * This makes every observed element report the given size. Call `vi.unstubAllGlobals()` afterwards.
 */
export function stubElementSize(width: number, height: number): void {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe(target: Element) {
        this.callback([{ target, contentRect: { width, height } } as ResizeObserverEntry], this as never);
      }
      disconnect() {}
      unobserve() {}
    },
  );
}
