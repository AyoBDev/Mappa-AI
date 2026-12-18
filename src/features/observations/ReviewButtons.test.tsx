import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makePack } from "@/test/fixtures";
import { makeFakeDataSource, renderWithSource } from "@/test/render";
import { ReviewButtons } from "./ReviewButtons";

const prompts = makePack().prompts;

function setup(onReviewed = vi.fn(), source = makeFakeDataSource()) {
  renderWithSource(<ReviewButtons observationId="D-001" prompts={prompts} onReviewed={onReviewed} />, source);
  return { source, onReviewed };
}

function typeNote(text: string) {
  fireEvent.change(screen.getByLabelText(/note \(optional\)/i), { target: { value: text } });
}

describe("ReviewButtons", () => {
  it("offers the four review actions", () => {
    setup();
    for (const name of ["Confirm", "Correct", "Dismiss", "Request more info"]) {
      expect(screen.getByRole("button", { name })).toBeEnabled();
    }
  });

  it.each([
    ["Confirm", "confirm"],
    ["Dismiss", "dismiss"],
    ["Request more info", "request_more_info"],
  ])("%s calls DataSource.review with action %s and no note when none is typed", async (button, action) => {
    const { source, onReviewed } = setup();
    fireEvent.click(screen.getByRole("button", { name: button }));
    await waitFor(() => expect(source.review).toHaveBeenCalledTimes(1));
    expect(source.review).toHaveBeenCalledWith("D-001", { action });
    await waitFor(() => expect(onReviewed).toHaveBeenCalledTimes(1));
  });

  it("passes the optional note through", async () => {
    const { source } = setup();
    typeNote("  seen on site visit ");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    await waitFor(() => expect(source.review).toHaveBeenCalled());
    expect(source.review).toHaveBeenCalledWith("D-001", { action: "dismiss", note: "seen on site visit" });
  });

  it("Correct opens a class picker and cannot be submitted until a class is chosen", async () => {
    const { source } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Correct" }));
    expect(source.review).not.toHaveBeenCalled();
    const submit = screen.getByRole("button", { name: "Submit correction" });
    expect(submit).toBeDisabled();
    fireEvent.click(submit);
    expect(source.review).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Correct class"), { target: { value: "streetlight_candidate" } });
    expect(submit).toBeEnabled();
    typeNote("it is a lamp");
    fireEvent.click(submit);
    await waitFor(() => expect(source.review).toHaveBeenCalledTimes(1));
    expect(source.review).toHaveBeenCalledWith("D-001", {
      action: "correct",
      newClassKey: "streetlight_candidate",
      note: "it is a lamp",
    });
  });

  it("lists the active pack's prompts in the class picker", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Correct" }));
    const options = screen.getAllByRole("option").map((option) => option.textContent);
    expect(options).toEqual(["Choose a class…", "possible pothole", "streetlight candidate"]);
  });

  it("Cancel closes the picker without calling review", () => {
    const { source } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Correct" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByLabelText("Correct class")).toBeNull();
    expect(source.review).not.toHaveBeenCalled();
  });

  it("shows the error and re-enables the buttons when review fails", async () => {
    const source = makeFakeDataSource({
      review: async () => {
        throw new Error("Server said no");
      },
    });
    const { onReviewed } = setup(vi.fn(), source);
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Server said no");
    expect(screen.getByRole("button", { name: "Confirm" })).toBeEnabled();
    expect(onReviewed).not.toHaveBeenCalled();
  });

  it("disables every action while a review is in flight", async () => {
    let finish: (value: { id: string; reviewState: "confirmed" }) => void = () => {};
    const source = makeFakeDataSource({ review: () => new Promise((resolve) => (finish = resolve)) });
    setup(vi.fn(), source);
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Dismiss" })).toBeDisabled());
    finish({ id: "D-001", reviewState: "confirmed" });
    await waitFor(() => expect(screen.getByRole("button", { name: "Dismiss" })).toBeEnabled());
  });

  it("clears the note after a successful review", async () => {
    setup();
    typeNote("temp");
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(screen.getByLabelText(/note \(optional\)/i)).toHaveValue(""));
  });
});
