import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatusPill, type StatusState } from "./StatusPill";
import { LabelTag, type LabelKind } from "./LabelTag";

const WORDING: Record<StatusState, string> = {
  live: "LIVE",
  connecting: "CONNECTING",
  reconnecting: "RECONNECTING",
  stream_offline: "STREAM OFFLINE",
  ai_offline: "AI VISION OFFLINE",
  ai_not_configured: "AI VISION NOT CONFIGURED",
  inference_error: "INFERENCE ERROR",
  ai_loading: "AI VISION LOADING",
  ai_ready: "AI VISION READY",
  gps_offline: "GPS OFFLINE",
  stopped: "STOPPED",
  clip_playing: "CLIP PLAYING",
  gps_acquiring: "GPS ACQUIRING",
  gps_located: "GPS LOCATED",
  gps_low_accuracy: "GPS LOW ACCURACY",
  gps_unavailable: "GPS UNAVAILABLE",
};

describe("StatusPill", () => {
  it.each(Object.entries(WORDING))("state %s shows exactly %s", (state, text) => {
    render(<StatusPill state={state as StatusState} />);
    expect(screen.getByRole("status")).toHaveTextContent(new RegExp(`^${text}$`));
  });

  it.each(Object.keys(WORDING).filter((state) => state !== "live"))(
    "the non-live state %s never renders the word LIVE",
    (state) => {
      render(<StatusPill state={state as StatusState} />);
      expect(screen.getByRole("status").textContent).not.toMatch(/\bLIVE\b/);
    },
  );

  it("marks connecting states with a dashed border and live with a solid dot", () => {
    const { rerender } = render(<StatusPill state="connecting" />);
    expect(screen.getByRole("status").className).toContain("border-dashed");
    rerender(<StatusPill state="live" />);
    expect(screen.getByRole("status").className).not.toContain("border-dashed");
    expect(screen.getByRole("status").querySelector("[data-dot]")).not.toBeNull();
  });

  it("can prefix a channel name without changing the state wording", () => {
    render(<StatusPill state="stream_offline" channel="Stream" />);
    expect(screen.getByRole("status")).toHaveAccessibleName(/Stream: STREAM OFFLINE/);
  });
});

const TAGS: Record<LabelKind, string> = {
  synthetic: "DEMO / SYNTHETIC",
  manual_location: "MANUAL LOCATION",
  fallback_relay: "DEMO FALLBACK: FRAME RELAY",
  prerecorded: "PRERECORDED DEMO CLIP",
  recorded_session: "RECORDED SESSION · NOT LIVE",
  demo_mode: "DEMO MODE",
};

describe("LabelTag", () => {
  it.each(Object.entries(TAGS))("kind %s shows exactly %s", (kind, text) => {
    render(<LabelTag kind={kind as LabelKind} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
