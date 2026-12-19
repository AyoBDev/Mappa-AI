import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { makeCaptureDeps } from "@/test/fakeCapture";
import Pair from "./Pair";

function renderPair() {
  const harness = makeCaptureDeps();
  render(
    <MemoryRouter>
      <Pair deps={harness.deps} />
    </MemoryRouter>,
  );
  return harness;
}

function typeCode(value: string) {
  fireEvent.change(screen.getByLabelText("6-digit code"), { target: { value } });
}

describe("Pair", () => {
  it("asks for the six-digit code shown on the laptop", () => {
    renderPair();

    expect(screen.getByRole("heading", { name: "Enter the 6-digit code" })).toBeInTheDocument();
    expect(screen.getByLabelText("6-digit code")).toBeInTheDocument();
  });

  it("keeps Continue disabled until all six digits are typed", () => {
    renderPair();
    const continueButton = screen.getByRole("button", { name: "Continue" });
    expect(continueButton).toBeDisabled();

    typeCode("12345");
    expect(continueButton).toBeDisabled();

    typeCode("123456");
    expect(continueButton).toBeEnabled();
  });

  it("ignores anything that is not a digit and stops at six", () => {
    renderPair();

    typeCode("12a-34 5678");

    expect(screen.getByLabelText("6-digit code")).toHaveValue("123456");
  });

  it("opens the same join flow, pairing with the code instead of a link", async () => {
    const harness = renderPair();
    typeCode("123456");

    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("heading", { name: "Join Mappa session?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Join" }));

    await screen.findByText("Camera is on");
    expect(harness.deps.pair).toHaveBeenCalledWith({ code: "123456" }, "Test phone");
  });
});
