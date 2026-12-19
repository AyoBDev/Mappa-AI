import type { InferenceResult } from "@/lib/schemas";

export interface EncodedFrame {
  blob: Blob;
  width: number;
  height: number;
}

/** A frame that was sent to the model and what came back, kept together for capture (Block F). */
export interface SampledResult extends EncodedFrame {
  result: InferenceResult;
  frameTimestamp: string;
}

export type SkipReason = "busy" | "no_frame";

export type FrameElement = HTMLVideoElement | HTMLCanvasElement;

export interface FrameSamplerOptions {
  getFrameElement: () => FrameElement | null;
  intervalMs: number;
  maxSidePx: number;
  /** Draws the element scaled so its long side is `maxSidePx` and returns a JPEG, or null if it has no picture yet. */
  encodeFrame?: (element: FrameElement, maxSidePx: number) => Promise<EncodedFrame | null>;
  infer: (blob: Blob, details: { frameTimestamp: string }) => Promise<InferenceResult | "busy">;
  onResult: (sampled: SampledResult) => void;
  onSkip: (reason: SkipReason) => void;
  onError: (error: unknown) => void;
}

export interface FrameSampler {
  /** Analyses a frame right now instead of waiting for the interval. Ignored while one is in flight. */
  sampleNow(): void;
  start(): void;
  stop(): void;
}

const JPEG_MIME_TYPE = "image/jpeg";
const JPEG_QUALITY = 0.8;

function sourceSize(element: FrameElement): { width: number; height: number } {
  return element instanceof HTMLVideoElement
    ? { width: element.videoWidth, height: element.videoHeight }
    : { width: element.width, height: element.height };
}

/** The browser's way of making a JPEG from the current video frame. */
export async function encodeFrameAsJpeg(element: FrameElement, maxSidePx: number): Promise<EncodedFrame | null> {
  const source = sourceSize(element);
  if (source.width <= 0 || source.height <= 0) return null;
  const scale = Math.min(1, maxSidePx / Math.max(source.width, source.height));
  const width = Math.round(source.width * scale);
  const height = Math.round(source.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(element, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, JPEG_MIME_TYPE, JPEG_QUALITY));
  return blob ? { blob, width, height } : null;
}

/**
 * Sends one frame at a time. The next frame goes out as soon as the previous result returns, but
 * never sooner than `intervalMs` after the previous send, so a slow model is followed closely and
 * a fast one is not hammered. There is never more than one request in flight.
 */
export function createFrameSampler(options: FrameSamplerOptions): FrameSampler {
  const encodeFrame = options.encodeFrame ?? encodeFrameAsJpeg;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let lastSendAt = 0;
  let inFlight = false;

  function scheduleNext() {
    if (!running) return;
    clearTimeout(timer);
    const waitMs = Math.max(0, lastSendAt + options.intervalMs - Date.now());
    timer = setTimeout(() => void sampleOnce(), waitMs);
  }

  async function sampleOnce() {
    inFlight = true;
    lastSendAt = Date.now();
    try {
      const element = options.getFrameElement();
      const encoded = element ? await encodeFrame(element, options.maxSidePx) : null;
      if (!encoded) {
        options.onSkip("no_frame");
        return;
      }
      const frameTimestamp = new Date().toISOString();
      const result = await options.infer(encoded.blob, { frameTimestamp });
      if (!running) return;
      if (result === "busy") options.onSkip("busy");
      else options.onResult({ ...encoded, result, frameTimestamp });
    } catch (error) {
      if (running) options.onError(error);
    } finally {
      inFlight = false;
      scheduleNext();
    }
  }

  return {
    sampleNow() {
      if (!running || inFlight) return;
      clearTimeout(timer);
      void sampleOnce();
    },
    start() {
      if (running) return;
      running = true;
      lastSendAt = Date.now();
      scheduleNext();
    },
    stop() {
      running = false;
      clearTimeout(timer);
      timer = undefined;
    },
  };
}
