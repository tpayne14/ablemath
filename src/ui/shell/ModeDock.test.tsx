import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, useSettings } from "../../settings/settings";
import { axeViolations } from "../../test/axe";
import { ModeDock, type ModeDockItem } from "./ModeDock";
import { ModePanel } from "./ModePanel";
import { ModeTop } from "./ModeTop";

beforeEach(() => useSettings.setState({ ...DEFAULT_SETTINGS }));

const icon = <svg aria-hidden="true" />;
const groups: ModeDockItem[][] = [
  [{ id: "select", label: "Select", icon, key: "S", buttonProps: { "data-geometry-tool": "select" } }],
  [
    {
      flyout: "Constructions",
      menuTestId: "construct-menu",
      buttonProps: { "data-testid": "construct-button" },
      members: [
        { id: "midpoint", label: "Midpoint", icon },
        { id: "bisector", label: "Angle bisector", icon },
      ],
    },
  ],
];

function Harness({ onPick = () => {} }: { onPick?(id: string, byKeyboard: boolean): void }) {
  const [active, setActive] = useState("select");
  return (
    <ModeDock
      label="Geometry tools"
      groups={groups}
      active={active}
      onSelect={(id, k) => {
        setActive(id);
        onPick(id, k);
      }}
    />
  );
}

describe("ModeDock", () => {
  it("is a named nav and keeps the tools' data attributes", () => {
    render(<Harness />);
    expect(screen.getByRole("navigation", { name: "Geometry tools" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Select" }).getAttribute("data-geometry-tool")).toBe("select");
    expect(screen.getByRole("button", { name: "Select" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("says where to drop something to take it away, over the tools, and nothing otherwise", () => {
    const dock = (drop: { label: string; over: boolean } | null) => (
      <ModeDock label="Geometry tools" groups={groups} active="select" onSelect={() => {}} drop={drop} />
    );
    const { rerender } = render(dock(null));
    expect(screen.queryByTestId("mode-drop")).toBeNull();
    rerender(dock({ label: "Drop here to remove", over: false }));
    expect(screen.getByTestId("mode-drop").textContent).toBe("Drop here to remove");
    expect(screen.getByTestId("mode-drop").hasAttribute("data-over")).toBe(false);
    rerender(dock({ label: "Let go to remove it", over: true }));
    expect(screen.getByTestId("mode-drop").textContent).toBe("Let go to remove it");
    expect(screen.getByTestId("mode-drop").hasAttribute("data-over")).toBe(true);
    // The tools are still there for a screen reader: the words are announced by the mode.
    expect(screen.getByRole("button", { name: "Select" })).toBeTruthy();
  });

  const flyout = () => screen.queryByRole("group", { name: "Constructions" });

  it("choosing a flyout's tool opens it, and it stays through its options until another kind is chosen", async () => {
    const user = userEvent.setup();
    const pick = vi.fn();
    render(<Harness onPick={pick} />);
    expect(flyout()).toBeNull();
    const button = screen.getByRole("button", { name: "Constructions: midpoint" });
    await user.click(button);
    expect(pick).toHaveBeenCalledWith("midpoint", false);
    expect(flyout()?.getAttribute("data-testid")).toBe("construct-menu");
    await user.click(screen.getByRole("button", { name: "Angle bisector" }));
    expect(pick).toHaveBeenLastCalledWith("bisector", false);
    expect(screen.getByRole("button", { name: "Angle bisector" }).getAttribute("aria-pressed")).toBe("true");
    // Choosing the one in hand again changes nothing.
    pick.mockClear();
    await user.click(screen.getByRole("button", { name: "Angle bisector" }));
    expect(pick).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Constructions: angle bisector" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Select" }));
    expect(flyout()).toBeNull();
  });

  it("Arrow Up opens it, Tab follows its button, arrows move in it and Escape closes it back to the button", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const button = screen.getByRole("button", { name: "Constructions: midpoint" });
    button.focus();
    await user.keyboard("{ArrowUp}");
    expect(screen.getByRole("button", { name: "Midpoint" })).toBe(document.activeElement);
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: "Angle bisector" })).toBe(document.activeElement);
    await user.keyboard("{Escape}");
    expect(flyout()).toBeNull();
    expect(document.activeElement).toBe(button);
    await user.keyboard("{ArrowUp}{Shift>}{Tab}{/Shift}");
    expect(document.activeElement).toBe(button);
    await user.tab();
    expect(screen.getByRole("button", { name: "Midpoint" })).toBe(document.activeElement);
  });

  it("has no accessibility violations, open or closed", async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness />);
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Constructions: midpoint" }));
    await user.click(screen.getByRole("button", { name: "Constructions: midpoint" }));
    expect(await axeViolations(document.body)).toEqual([]);
  });
});

describe("ModeTop and ModePanel", () => {
  it("shows Done and the name, keeps the screen-reader heading and the done hook", async () => {
    const user = userEvent.setup();
    const done = vi.fn();
    render(
      <ModeTop
        titleId="t"
        heading="Geometry: Triangle ABC"
        name="triangle ABC"
        onDone={done}
        doneProps={{ "data-geometry-done": "" }}
        hint={<p>hint</p>}
      />,
    );
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Geometry: Triangle ABC");
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(done).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Done" }).hasAttribute("data-geometry-done")).toBe(true);
  });

  it("Escape closes a panel and returns focus to its button", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const ref = { current: null as HTMLButtonElement | null };
    render(
      <>
        <button ref={ref}>Open</button>
        <ModePanel title="Snap" onClose={onClose} returnFocus={ref}>
          <input aria-label="x" />
        </ModePanel>
      </>,
    );
    await user.click(screen.getByLabelText("x"));
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
    expect(document.activeElement).toBe(ref.current);
  });
});
