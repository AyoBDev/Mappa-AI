import { StatusEmitter, type VideoSource } from "./videoSource";

/** Where the founder puts a real clip. It is not committed with the app. */
export const PRERECORDED_CLIP_URL = "/demo/clip.mp4";
export const MISSING_CLIP_MESSAGE = "Add a real clip at public/demo/clip.mp4";

const VIDEO_CONTENT_TYPE_PREFIX = "video/";

/**
 * True only if a real video file is served at the clip address. The dev server answers a missing file
 * with the app's own HTML page and status 200, so the content type is checked as well as the status.
 */
export async function isClipAvailable(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  try {
    const response = await fetchImpl(PRERECORDED_CLIP_URL, { method: "HEAD" });
    const contentType = response.headers.get("content-type") ?? "";
    return response.ok && contentType.startsWith(VIDEO_CONTENT_TYPE_PREFIX);
  } catch {
    return false;
  }
}

function createClipElement(): HTMLVideoElement {
  const video = document.createElement("video");
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.setAttribute("src", PRERECORDED_CLIP_URL);
  return video;
}

/**
 * The demo clip as a video feed: a looping `<video>` the frame sampler reads like any other source.
 * The real model still analyses its frames. The UI must label it PRERECORDED DEMO CLIP the whole time.
 */
export function createPrerecordedSource(): VideoSource {
  const emitter = new StatusEmitter();
  const video = createClipElement();

  video.addEventListener("playing", () => emitter.set("connected"));
  video.addEventListener("error", () => emitter.set("offline"));

  return {
    kind: "prerecorded",
    get status() {
      return emitter.status;
    },
    getFrameElement: () => video,
    async start() {
      emitter.set("connecting");
      try {
        await video.play();
      } catch {
        emitter.set("offline");
      }
    },
    stop() {
      video.pause();
      video.removeAttribute("src");
      video.load(); // releases the file; removing the attribute alone keeps it loaded
      emitter.set("stopped");
    },
    onStatusChange: (callback) => emitter.subscribe(callback),
  };
}
