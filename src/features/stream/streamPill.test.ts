import { describe, expect, it } from "vitest";
import { streamPillState } from "./streamPill";
import type { StreamStatus } from "./videoSource";

describe("streamPillState", () => {
  it("shows LIVE only when connected and frames are fresh", () => {
    expect(streamPillState("connected", true)).toBe("live");
  });

  it("does not show LIVE when connected but no frames are arriving", () => {
    expect(streamPillState("connected", false)).toBe("connecting");
  });

  it.each<StreamStatus>(["idle", "connecting", "reconnecting", "offline", "stopped"])(
    "never shows LIVE for %s, even if the last frame is still fresh",
    (status) => {
      expect(streamPillState(status, true)).not.toBe("live");
    },
  );

  it("says RECONNECTING when a stream that was live stops delivering frames while still 'connected'", () => {
    expect(streamPillState("connected", false, true)).toBe("reconnecting");
  });

  it("still says CONNECTING for a connection that has never delivered a frame", () => {
    expect(streamPillState("connected", false, false)).toBe("connecting");
  });

  it("maps the other statuses to honest wording", () => {
    expect(streamPillState("idle", false)).toBe("stream_offline");
    expect(streamPillState("connecting", false)).toBe("connecting");
    expect(streamPillState("reconnecting", false)).toBe("reconnecting");
    expect(streamPillState("offline", false)).toBe("stream_offline");
    expect(streamPillState("stopped", false)).toBe("stream_offline");
  });
});
