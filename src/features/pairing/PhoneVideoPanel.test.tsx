import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FakeVideoSource } from "@/test/fakeVideoSource";
import { PhoneVideoPanel } from "./PhoneVideoPanel";
import type { PhoneConnection } from "./usePhoneConnection";

function connection(overrides: Partial<PhoneConnection>): PhoneConnection {
  return {
    phase: "connected",
    created: null,
    status: null,
    source: null,
    sessionId: "s-1",
    streamStatus: "connected",
    framesAreFresh: true,
    framesPerSecond: null,
    clipAvailable: true,
    pill: "live",
    nowMs: 0,
    error: null,
    endError: null,
    connect: vi.fn(),
    startClip: vi.fn(),
    stop: vi.fn(),
    ...overrides,
  };
}

describe("PhoneVideoPanel with the prerecorded clip", () => {
  it.each(["clip_playing", "connecting", "reconnecting", "stream_offline"] as const)(
    "keeps the PRERECORDED DEMO CLIP label on screen while the pill reads %s",
    (pill) => {
      render(<PhoneVideoPanel phone={connection({ pill })} source={new FakeVideoSource("prerecorded")} />);
      expect(screen.getByText("PRERECORDED DEMO CLIP")).toBeInTheDocument();
    },
  );

  it("never calls the clip live", () => {
    render(<PhoneVideoPanel phone={connection({ pill: "clip_playing" })} source={new FakeVideoSource("prerecorded")} />);
    expect(screen.getByRole("status")).toHaveAccessibleName("Stream: CLIP PLAYING");
    expect(screen.queryByText(/Phone camera/)).toBeNull();
  });
});

describe("PhoneVideoPanel with a phone", () => {
  it("names the phone camera and has no clip label", () => {
    render(<PhoneVideoPanel phone={connection({})} source={new FakeVideoSource("webrtc")} />);
    expect(screen.getByText(/Phone camera/)).toBeInTheDocument();
    expect(screen.queryByText("PRERECORDED DEMO CLIP")).toBeNull();
  });
});

describe("the video stage", () => {
  it("is a landscape 16:9 stage that is not squeezed to a third of the screen height", () => {
    render(<PhoneVideoPanel phone={connection({})} source={new FakeVideoSource("webrtc")} />);

    const stage = screen.getByTestId("video-stage");
    expect(stage.className).toContain("aspect-video");
    expect(stage.className).not.toContain("max-h-[34vh]");
    expect(stage.className).toMatch(/max-h-\[\d+vh\]/);
  });

  it("shows the whole picture, so a portrait phone video is letterboxed and never cropped", () => {
    const source = new FakeVideoSource("webrtc");
    render(<PhoneVideoPanel phone={connection({})} source={source} />);

    expect(screen.getByTestId("video-slot").querySelector("video")?.className).toContain("object-contain");
  });
});
