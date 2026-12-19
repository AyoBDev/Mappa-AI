import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "./Button";

describe("Button", () => {
  it("has a danger variant for End session, in the founder's error colours", () => {
    render(<Button variant="danger">End session</Button>);
    const button = screen.getByRole("button", { name: "End session" });
    expect(button).toHaveClass("bg-error-soft", "text-error");
  });

  it("keeps the other variants on brand colours only", () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole("button", { name: "Save" })).not.toHaveClass("bg-error-soft");
  });
});
