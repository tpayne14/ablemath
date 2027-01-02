import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axeViolations } from "../../test/axe";
import { Button } from "./Button";
import { Tooltip, TOOLTIP_DELAY_MS } from "./Tooltip";
import { focusQuietly } from "./quietFocus";
import { ToolButton } from "./ToolButton";

const Icon = () => <svg />;

afterEach(() => vi.useRealTimers());

describe("Tooltip", () => {
  it("shows the name and key on keyboard focus at once, linked with aria-describedby", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip label="Pen" shortcut="P">
        <button type="button">Pen</button>
      </Tooltip>,
    );
    expect(screen.queryByRole("tooltip")).toBeNull();
    await user.tab();
    const tip = screen.getByRole("tooltip");
    expect(tip).toHaveTextContent("Pen");
    expect(tip).toHaveTextContent("P");
    expect(screen.getByRole("button")).toHaveAccessibleDescription(/Pen/);
    expect(screen.getByRole("button")).toHaveAttribute("aria-describedby", tip.id);
    await user.tab();
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(screen.getByRole("button")).not.toHaveAttribute("aria-describedby");
  });

  it("stays away for a focus the app gives (a mode opening), and shows once the person comes back to it", async () => {
    const user = userEvent.setup();
    render(
      <>
        <Tooltip label="Select">
          <button type="button">S</button>
        </Tooltip>
        <button type="button">Next</button>
      </>,
    );
    const button = screen.getByRole("button", { name: "S" });
    act(() => focusQuietly(button));
    expect(button).toHaveFocus();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    await user.tab();
    await user.tab({ shift: true });
    expect(button).toHaveFocus();
    expect(screen.getByRole("tooltip")).toHaveTextContent("Select");
  });

  it("shows on hover after 400 ms, and goes when the pointer leaves", () => {
    vi.useFakeTimers();
    // Long after any other tooltip, or this one would come sooner (the next test).
    vi.advanceTimersByTime(1000);
    render(
      <Tooltip label="Undo" shortcut="Ctrl + Z">
        <button type="button">Undo</button>
      </Tooltip>,
    );
    const button = screen.getByRole("button");
    act(() => {
      button.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
    });
    // React's onPointerEnter comes from pointerover.
    act(() => vi.advanceTimersByTime(TOOLTIP_DELAY_MS - 1));
    expect(screen.queryByRole("tooltip")).toBeNull();
    act(() => vi.advanceTimersByTime(2));
    expect(screen.getByRole("tooltip")).toHaveTextContent("Undo");
    act(() => {
      button.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse" }));
    });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("hides while its control is scrolled out of sight, and comes back with it", async () => {
    const user = userEvent.setup();
    render(
      <div data-testid="row" style={{ overflowX: "auto", overflowY: "auto" }}>
        <Tooltip label="Undo">
          <button type="button">Undo</button>
        </Tooltip>
      </div>,
    );
    const at = (left: number) => new DOMRect(left, 0, 40, 40);
    vi.spyOn(screen.getByTestId("row"), "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 200, 40));
    const place = vi.spyOn(screen.getByRole("button"), "getBoundingClientRect").mockReturnValue(at(300));
    await user.tab();
    expect(screen.getByRole("tooltip")).toHaveStyle({ opacity: 0 });
    place.mockReturnValue(at(100));
    await vi.waitFor(() => expect(screen.getByRole("tooltip")).toHaveStyle({ opacity: 1 }));
    place.mockReturnValue(at(300));
    await vi.waitFor(() => expect(screen.getByRole("tooltip")).toHaveStyle({ opacity: 0 }));
  });

  it("doesn't show for a control the page moves under a still pointer, until the pointer moves", () => {
    vi.useFakeTimers();
    vi.advanceTimersByTime(1000);
    render(
      <Tooltip label="Undo">
        <button type="button">Undo</button>
      </Tooltip>,
    );
    const button = screen.getByRole("button");
    const point = (type: string, clientX: number) =>
      act(() => {
        button.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: "mouse", clientX, clientY: 5 }));
      });
    act(() => {
      window.dispatchEvent(new PointerEvent("pointermove", { clientX: 20, clientY: 5 }));
    });
    point("pointerover", 20);
    act(() => vi.advanceTimersByTime(TOOLTIP_DELAY_MS * 2));
    expect(screen.queryByRole("tooltip")).toBeNull();
    point("pointermove", 24);
    act(() => vi.advanceTimersByTime(TOOLTIP_DELAY_MS + 1));
    expect(screen.getByRole("tooltip")).toHaveTextContent("Undo");
  });

  it("comes sooner along a row of buttons, once one has shown", () => {
    vi.useFakeTimers();
    vi.advanceTimersByTime(1000);
    render(
      <>
        <Tooltip label="Pen">
          <button type="button">Pen</button>
        </Tooltip>
        <Tooltip label="Eraser">
          <button type="button">Eraser</button>
        </Tooltip>
      </>,
    );
    const [pen, eraser] = screen.getAllByRole("button");
    const over = (el: Element, from: Element | null) =>
      el.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse", relatedTarget: from }));
    const out = (el: Element, to: Element) =>
      el.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse", relatedTarget: to }));
    act(() => void over(pen!, null));
    act(() => vi.advanceTimersByTime(TOOLTIP_DELAY_MS + 1));
    expect(screen.getByRole("tooltip")).toHaveTextContent("Pen");
    act(() => {
      out(pen!, eraser!);
      over(eraser!, pen!);
    });
    act(() => vi.advanceTimersByTime(100));
    expect(screen.getByRole("tooltip")).toHaveTextContent("Eraser");
    vi.useRealTimers();
  });

  it("hides on Escape, and never takes the pointer", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip label="Pen">
        <button type="button">Pen</button>
      </Tooltip>,
    );
    await user.tab();
    expect(screen.getByRole("tooltip").className).toContain("pointer-events-none");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("keeps the child's own handlers and its own aria-describedby", async () => {
    const user = userEvent.setup();
    const onFocus = vi.fn();
    render(
      <>
        <p id="own">Draws freehand</p>
        <Tooltip label="Pen">
          <button type="button" onFocus={onFocus} aria-describedby="own">
            Pen
          </button>
        </Tooltip>
      </>,
    );
    await user.tab();
    expect(onFocus).toHaveBeenCalled();
    expect(screen.getByRole("button").getAttribute("aria-describedby")).toMatch(/^own /);
  });

  it("is on every icon-only base button, and on a tool whose name shows only with Accessible sizes", async () => {
    const user = userEvent.setup();
    render(
      <>
        <Button iconOnly icon={<Icon />} aria-label="Close" shortcut="Esc" />
        <ToolButton label="Pen" icon={<Icon />} pressed={false} onSelect={() => {}} nameBySize shortcut="P" />
      </>,
    );
    await user.tab();
    expect(screen.getByRole("tooltip")).toHaveTextContent(/Close.*Esc/);
    await user.tab();
    expect(screen.getByRole("tooltip")).toHaveTextContent(/Pen.*P/);
    expect(screen.getAllByText("Pen", { selector: "span" })[0]!.className).toContain("names:not-sr-only");
  });

  it("passes axe, shown and hidden", async () => {
    const user = userEvent.setup();
    const { container } = render(<Button iconOnly icon={<Icon />} aria-label="Close" shortcut="Esc" />);
    expect(await axeViolations(container)).toEqual([]);
    await user.tab();
    // The tooltip sits in the body, outside the page's landmarks, as a floating label does.
    expect(await axeViolations(document.body, ["region"])).toEqual([]);
  });
});
