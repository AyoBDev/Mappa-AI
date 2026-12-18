import { useCallback, useEffect, useState } from "react";

export interface ElementSize {
  width: number;
  height: number;
}

/**
 * The pixel size of an element, kept up to date. Zero until the element has been measured.
 * Returns a callback ref to put on the element: the element may appear later than the component
 * (for example once the first frame arrives), and a plain ref object would never notice.
 */
export function useElementSize(): [(element: HTMLElement | null) => void, ElementSize] {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [size, setSize] = useState<ElementSize>({ width: 0, height: 0 });
  useEffect(() => {
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  const attach = useCallback((next: HTMLElement | null) => setElement(next), []);
  return [attach, size];
}
