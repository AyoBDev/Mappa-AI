import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ClipOption } from "./ClipOption";

describe("ClipOption", () => {
  it("offers the clip when it exists", () => {
    const onUse = vi.fn();
    render(<ClipOption available onUse={onUse} />);

    const button = screen.getByRole("button", { name: "Use prerecorded clip" });
    expect(button).toBeEnabled();
    fireEvent.click(button);

    expect(onUse).toHaveBeenCalledOnce();
    expect(screen.queryByText(/Add a real clip/)).toBeNull();
  });

  it("is disabled with the add-a-clip message when the clip is missing", () => {
    const onUse = vi.fn();
    render(<ClipOption available={false} onUse={onUse} />);

    const button = screen.getByRole("button", { name: "Use prerecorded clip" });
    expect(button).toBeDisabled();
    expect(screen.getByText("Add a real clip at public/demo/clip.mp4")).toBeInTheDocument();
    fireEvent.click(button);
    expect(onUse).not.toHaveBeenCalled();
  });

  it("is disabled, without claiming the clip is missing, while it is still being checked", () => {
    render(<ClipOption available={null} onUse={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Use prerecorded clip" })).toBeDisabled();
    expect(screen.queryByText(/Add a real clip/)).toBeNull();
  });

  it("says the clip is not live", () => {
    render(<ClipOption available onUse={vi.fn()} />);
    expect(screen.getByText(/not live/i)).toBeInTheDocument();
  });
});
