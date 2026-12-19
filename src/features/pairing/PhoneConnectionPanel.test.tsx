import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PhoneConnectionPanel } from "./PhoneConnectionPanel";
import type { PhoneConnection } from "./usePhoneConnection";

function idlePhone(overrides: Partial<PhoneConnection> = {}): PhoneConnection {
  return {
    phase: "idle",
    created: null,
    status: null,
    source: null,
    sessionId: null,
    streamStatus: "idle",
    framesAreFresh: false,
    framesPerSecond: null,
    clipAvailable: true,
    pill: "stream_offline",
    nowMs: 0,
    error: null,
    endError: null,
    connect: vi.fn(),
    startClip: vi.fn(),
    stop: vi.fn(),
    ...overrides,
  };
}

describe("PhoneConnectionPanel when no phone is connected", () => {
  it("keeps the same large landscape stage as the live video, so the page does not jump when video starts", () => {
    render(<PhoneConnectionPanel phone={idlePhone()} />);

    const stage = screen.getByTestId("video-stage");
    expect(stage.className).toContain("aspect-video");
    expect(stage.className).not.toContain("max-h-[34vh]");
  });

  it("offers the prerecorded clip beside the empty stage", () => {
    render(<PhoneConnectionPanel phone={idlePhone()} />);
    expect(screen.getByRole("button", { name: "Use prerecorded clip" })).toBeEnabled();
  });

  it("does not offer the clip while a session is being created or a phone is connected", () => {
    const { rerender } = render(<PhoneConnectionPanel phone={idlePhone({ phase: "creating" })} />);
    expect(screen.queryByRole("button", { name: "Use prerecorded clip" })).toBeNull();
    rerender(<PhoneConnectionPanel phone={idlePhone({ phase: "error", error: "x" })} />);
    expect(screen.getByRole("button", { name: "Use prerecorded clip" })).toBeInTheDocument();
  });
});
