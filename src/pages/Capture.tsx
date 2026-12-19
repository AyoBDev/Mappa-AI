import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { createBrowserCaptureDeps, type CaptureDeps } from "@/features/pairing/captureDeps";
import { CaptureFlow } from "@/features/pairing/CaptureFlow";

interface CaptureProps {
  /** Tests pass fakes; the app uses the real browser. */
  deps?: CaptureDeps;
}

/** /capture/:token, the page the QR code opens on the phone. */
export default function Capture({ deps }: CaptureProps) {
  const { token = "" } = useParams();
  const browserDeps = useMemo(() => deps ?? createBrowserCaptureDeps(), [deps]);
  return <CaptureFlow credential={{ token }} deps={browserDeps} />;
}
