import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import type { PhoneConnection } from "./usePhoneConnection";

/** `/command?source=clip` is the link from the demo page: start the prerecorded clip once. */
export const CLIP_LINK_PARAM = "source";
export const CLIP_LINK_VALUE = "clip";

/** Starts the clip once if the page was opened from the clip link and the clip exists. */
export function useClipFromLink(phone: Pick<PhoneConnection, "phase" | "clipAvailable" | "startClip">): void {
  const [params] = useSearchParams();
  const alreadyStarted = useRef(false);
  const asked = params.get(CLIP_LINK_PARAM) === CLIP_LINK_VALUE;

  useEffect(() => {
    if (!asked || alreadyStarted.current) return;
    if (phone.clipAvailable !== true || phone.phase !== "idle") return;
    alreadyStarted.current = true;
    phone.startClip();
  }, [asked, phone]);
}
