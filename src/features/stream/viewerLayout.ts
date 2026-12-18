/**
 * Shape of the live video stage on /command. A landscape 16:9 stage that grows with its column; it is
 * capped by screen height only so it never pushes the rest of the page far out of view.
 */
export const VIDEO_STAGE_CLASS =
  "relative flex aspect-video max-h-[62vh] w-full items-center justify-center overflow-hidden rounded-card bg-navy";
