import { useEffect, useRef, useState } from "react";
import { Button, LabelTag, StatusPill } from "@/components/ui";
import { VIDEO_STAGE_CLASS } from "@/features/stream/viewerLayout";
import type { VideoSource } from "@/features/stream/videoSource";
import type { PhoneConnection } from "./usePhoneConnection";

const VIDEO_CLASS = "size-full object-contain";

function useVideoResolution(element: HTMLVideoElement | HTMLCanvasElement | null | undefined): string | null {
  const [resolution, setResolution] = useState<string | null>(null);
  useEffect(() => {
    if (!(element instanceof HTMLVideoElement)) {
      setResolution(null);
      return;
    }
    const update = () =>
      setResolution(element.videoWidth && element.videoHeight ? `${element.videoWidth} × ${element.videoHeight}` : null);
    update();
    element.addEventListener("loadedmetadata", update);
    element.addEventListener("resize", update);
    return () => {
      element.removeEventListener("loadedmetadata", update);
      element.removeEventListener("resize", update);
    };
  }, [element]);
  return resolution;
}

function SourceLabel({ kind }: { kind: VideoSource["kind"] }) {
  if (kind === "relay") return <LabelTag kind="fallback_relay" />;
  if (kind === "prerecorded") return <LabelTag kind="prerecorded" />;
  return <span className="type-caption font-bold text-paper">Phone camera · WebRTC</span>;
}

interface PhoneVideoPanelProps {
  phone: PhoneConnection;
  source: VideoSource;
}

/** The live video, its honest status pill, the source label and Stop session. */
export function PhoneVideoPanel({ phone, source }: PhoneVideoPanelProps) {
  const slotRef = useRef<HTMLDivElement>(null);
  const element = source.getFrameElement();
  const resolution = useVideoResolution(element);

  useEffect(() => {
    const slot = slotRef.current;
    if (!slot || !element) return;
    element.className = VIDEO_CLASS;
    slot.replaceChildren(element);
    return () => element.remove();
  }, [element]);

  const showLive = phone.pill === "live";
  return (
    <div className="flex flex-col gap-2">
      <div data-testid="video-stage" className={VIDEO_STAGE_CLASS}>
        <div ref={slotRef} data-testid="video-slot" className="absolute inset-0" />
        {!showLive && (
          <p className="type-body relative px-6 text-center text-paper">
            {phone.streamStatus === "stopped" ? "The phone stopped sharing." : "No live video."}
          </p>
        )}
        <div className="absolute top-3 left-3 flex items-center gap-2">
          <StatusPill state={phone.pill} channel="Stream" />
          <SourceLabel kind={source.kind} />
        </div>
        {resolution && <span className="type-caption absolute right-3 bottom-3 font-bold text-paper">{resolution}</span>}
      </div>
      <div className="flex items-center justify-end gap-3">
        {phone.endError && (
          <p role="alert" className="type-caption font-bold text-error">
            {phone.endError}
          </p>
        )}
        <Button variant="secondary" size="sm" onClick={phone.stop}>
          Stop session
        </Button>
      </div>
    </div>
  );
}
