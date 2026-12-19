import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AIStatusPill } from "./AIStatusPill";
import type { AIStatus } from "./useLiveVision";

const WORDING: Array<[AIStatus, string]> = [
  ["ready", "AI VISION READY"],
  ["loading", "AI VISION LOADING"],
  ["offline", "AI VISION OFFLINE"],
  ["error", "INFERENCE ERROR"],
  ["not_configured", "AI VISION NOT CONFIGURED"],
];

describe("AIStatusPill", () => {
  it.each(WORDING)("says the right words for %s", (status, words) => {
    render(<AIStatusPill status={status} reason={null} onRetry={() => {}} />);

    expect(screen.getByRole("status", { name: `AI: ${words}` })).toBeInTheDocument();
  });

  it("offers Retry only when the model is offline", () => {
    const onRetry = vi.fn();
    const { rerender } = render(<AIStatusPill status="offline" reason={null} onRetry={onRetry} />);

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(<AIStatusPill status="ready" reason={null} onRetry={onRetry} />);
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("gives the reason when the server reported one", () => {
    render(<AIStatusPill status="offline" reason="OSError: weights not found" onRetry={() => {}} />);

    expect(screen.getByText("OSError: weights not found")).toBeInTheDocument();
  });
});
