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

export type SkipReason = "in_flight" | "busy" | "no_frame";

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
 * Sends one frame at a time to the model. If the last request has not come back, the tick is
 * skipped (stale frames are dropped, never queued).
 */
export function createFrameSampler(options: FrameSamplerOptions): FrameSampler {
  const encodeFrame = options.encodeFrame ?? encodeFrameAsJpeg;
  let timer: ReturnType<typeof setInterval> | undefined;
  let running = false;
  let requestInFlight = false;

  async function sampleOnce() {
    if (requestInFlight) {
      options.onSkip("in_flight");
      return;
    }
    requestInFlight = true;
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
      requestInFlight = false;
    }
  }

  return {
    start() {
      if (running) return;
      running = true;
      timer = setInterval(() => void sampleOnce(), options.intervalMs);
    },
    stop() {
      running = false;
      clearInterval(timer);
      timer = undefined;
    },
  };
}
