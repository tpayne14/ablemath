import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAnnouncements } from "../a11y/announcer";
import { BoardNotice } from "./BoardNotice";
import { closeNotice, NOTICE_MS, showNotice } from "./boardNotice";

const said = () => useAnnouncements.getState().polite.text;

describe("the notice over the board", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    act(closeNotice);
    vi.useRealTimers();
  });

  it("says good news aloud, shows it, and takes it away by itself", () => {
    render(<BoardNotice />);
    act(() => showNotice("Copied the board as a picture"));
    expect(said()).toBe("Copied the board as a picture");
    expect(screen.getByTestId("board-notice")).toHaveTextContent("Copied the board as a picture");
    act(() => void vi.advanceTimersByTime(NOTICE_MS));
    expect(screen.queryByTestId("board-notice")).toBeNull();
  });

  it("keeps a problem until it is closed, as an alert", () => {
    render(<BoardNotice />);
    act(() => showNotice("That file isn't a picture.", "problem"));
    act(() => void vi.advanceTimersByTime(NOTICE_MS * 10));
    expect(screen.getByRole("alert")).toHaveTextContent("That file isn't a picture.");
    act(() => screen.getByRole("button", { name: "Close this message" }).click());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps what is going on, with how far it has got, until the next message", () => {
    render(<BoardNotice />);
    act(() => showNotice("Good news"));
    act(() => showNotice("Reading page 3 of 12", "busy", { done: 3, total: 12 }));
    act(() => void vi.advanceTimersByTime(NOTICE_MS * 10));
    expect(screen.getByTestId("board-notice")).toHaveTextContent("Reading page 3 of 12");
    expect(screen.getByTestId("board-notice").querySelector("[style]")).toHaveStyle({ width: "25%" });
  });
});
