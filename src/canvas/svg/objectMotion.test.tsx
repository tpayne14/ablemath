import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useRef } from "react";
import { useObjectMotion } from "./objectMotion";

/** jsdom has no Web Animations: each call is noted, and finished by hand. */
let played: { el: Element; frames: Keyframe[]; finish(): void }[] = [];
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function Board({ ids }: { ids: readonly string[] }) {
  const board = useRef<HTMLDivElement>(null);
  useObjectMotion(board);
  return (
    <div id="canvas-region">
      <div ref={board} data-testid="board">
        <svg>
          <g className="mc-objects">
            {ids.map((id) => (
              <g key={id} data-object-id={id} role="group" tabIndex={0} aria-label={id} />
            ))}
          </g>
        </svg>
        <div className="mc-board-html" />
        <input aria-label="typed in place" />
      </div>
      <button type="button">Paste</button>
    </div>
  );
}

describe("objects coming and going on the board", () => {
  beforeEach(() => {
    played = [];
    Element.prototype.animate = function (this: Element, frames) {
      let finish = () => {};
      const finished = new Promise<void>((resolve) => (finish = resolve));
      played.push({ el: this, frames: frames as Keyframe[], finish });
      return { finished } as unknown as Animation;
    };
  });
  afterEach(() => {
    delete document.documentElement.dataset.motion;
    delete (Element.prototype as Partial<Element>).animate;
  });

  it("brings in what is added, and not what was there", async () => {
    const { rerender, container } = render(<Board ids={["a"]} />);
    expect(played).toHaveLength(0);
    rerender(<Board ids={["a", "b"]} />);
    await settle();
    expect(played.map((p) => p.el)).toEqual([container.querySelector('[data-object-id="b"]')]);
    expect(played[0]!.frames[0]!.opacity).toBe(0);
  });

  it("fades a picture of what is deleted, which nothing can find or reach, and then takes it away", async () => {
    const { rerender, container } = render(<Board ids={["a", "b"]} />);
    rerender(<Board ids={["a"]} />);
    await settle();
    const picture = container.querySelector("[data-leaving]")!;
    expect(picture).toHaveAttribute("aria-hidden", "true");
    for (const name of ["data-object-id", "role", "tabindex", "aria-label"]) expect(picture).not.toHaveAttribute(name);
    played[0]!.finish();
    await settle();
    expect(container.querySelector("[data-leaving]")).toBeNull();
  });

  it("leaves alone what only changes its place in the order", async () => {
    const { rerender } = render(<Board ids={["a", "b", "c"]} />);
    rerender(<Board ids={["c", "a", "b"]} />);
    await settle();
    expect(played).toHaveLength(0);
  });

  it("doesn't bring in again what a person has just drawn or typed in place", async () => {
    const { rerender, getByTestId, getByLabelText } = render(<Board ids={[]} />);
    getByTestId("board").dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    rerender(<Board ids={["drawn"]} />);
    await settle();
    expect(played).toHaveLength(0);
    getByLabelText("typed in place").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    rerender(<Board ids={["drawn", "typed"]} />);
    await settle();
    expect(played).toHaveLength(0);
  });

  it("does nothing when much changes at once, or with Reduce motion", async () => {
    const { rerender } = render(<Board ids={[]} />);
    const many = Array.from({ length: 40 }, (_, i) => `o${i}`);
    rerender(<Board ids={many} />);
    await settle();
    document.documentElement.dataset.motion = "reduce";
    rerender(<Board ids={[...many, "one more"]} />);
    await settle();
    expect(played).toHaveLength(0);
  });
});
