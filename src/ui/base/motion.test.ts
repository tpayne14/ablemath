import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KINDS, motionOn, startMotion } from "./motion";

/** jsdom has no Web Animations: each call is noted, and finished by hand. */
interface Played {
  el: Element;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
  finish(): void;
}
let played: Played[] = [];
let stop = () => {};
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function add(html: string, to: Element = document.body): HTMLElement {
  const holder = document.createElement("div");
  holder.innerHTML = html;
  const el = holder.firstElementChild as HTMLElement;
  to.append(el);
  return el;
}

describe("motion", () => {
  beforeEach(() => {
    played = [];
    Element.prototype.animate = function (this: Element, frames, options) {
      let finish = () => {};
      const finished = new Promise<void>((resolve) => (finish = resolve));
      played.push({ el: this, frames: frames as Keyframe[], options: options as KeyframeAnimationOptions, finish });
      return { finished } as unknown as Animation;
    };
    stop = startMotion();
  });
  afterEach(() => {
    stop();
    document.body.replaceChildren();
    delete document.documentElement.dataset.motion;
    delete (Element.prototype as Partial<Element>).animate;
  });

  it.each(KINDS)("brings a %s in from nothing to where it belongs", async (kind) => {
    const el = add(`<div data-anim="${kind}">Menu</div>`);
    await settle();
    expect(played.length).toBeGreaterThan(0);
    expect(played.every((p) => p.el === el)).toBe(true);
    const fade = played.find((p) => "opacity" in p.frames[0]!)!;
    expect(Number(fade.frames[0]!.opacity)).toBeLessThan(1);
    expect(fade.frames[1]!.opacity).toBe(1);
    // Moving is added to the transform a bar is placed with, never put in its place.
    for (const p of played) if ("transform" in p.frames[0]!) expect(p.options.composite).toBe("add");
  });

  it("leaves a picture of what was taken away, out of everyone's reach, until it has faded", async () => {
    const before = add("<p>Before</p>");
    const el = add('<div data-anim="pop" id="menu" role="menu" data-testid="menu"><button id="a">Cut</button></div>');
    const after = add("<p>After</p>");
    await settle();
    played = [];
    el.remove();
    await settle();
    // Back in its own place, but not as itself: nothing finds it by its id, its role or its test id.
    expect([...document.body.children]).toEqual([before, el, after]);
    expect(el.inert).toBe(true);
    expect(el).toHaveAttribute("aria-hidden", "true");
    expect(document.getElementById("menu")).toBeNull();
    expect(document.getElementById("a")).toBeNull();
    expect(document.querySelector("[role=menu], [data-testid=menu], [data-anim]")).toBeNull();
    expect(el.style.pointerEvents).toBe("none");
    played.at(-1)!.finish();
    await settle();
    expect(el.isConnected).toBe(false);
    // And taking it off the page for good is not one more thing leaving.
    await settle();
    expect(document.body.children).toHaveLength(2);
  });

  it("does the same for what stays on the page and is shown with hidden, by a copy", async () => {
    const el = add('<div data-anim="pop" hidden id="menu"><button id="a">Open file</button></div>');
    await settle();
    expect(played).toEqual([]);
    el.hidden = false;
    await settle();
    expect(played.some((p) => p.el === el)).toBe(true);
    played = [];
    el.hidden = true;
    await settle();
    expect(el.hidden).toBe(true);
    expect(el.inert).not.toBe(true);
    const copy = el.nextElementSibling as HTMLElement;
    expect(copy).toHaveAttribute("data-leaving");
    expect(copy.inert).toBe(true);
    expect(document.querySelectorAll("#menu, #a")).toHaveLength(2);
    played.at(-1)!.finish();
    await settle();
    expect(copy.isConnected).toBe(false);
  });

  it("does nothing with Reduce motion: things are there, or not", async () => {
    document.documentElement.dataset.motion = "reduce";
    expect(motionOn()).toBe(false);
    const el = add('<div data-anim="dialog">Print</div>');
    await settle();
    el.remove();
    await settle();
    expect(played).toEqual([]);
    expect(el.isConnected).toBe(false);
  });

  it("leaves alone what has no data-anim, and what is only moved", async () => {
    const plain = add("<div>Plain</div>");
    const el = add('<div data-anim="rise">Bar</div>');
    await settle();
    played = [];
    document.body.append(el); // Moved after nothing: a removal and an addition, of something still here.
    document.body.prepend(el);
    plain.remove();
    await settle();
    expect(played).toEqual([]);
    expect(el.inert).not.toBe(true);
    expect(plain.isConnected).toBe(false);
  });

  it("goes with its surroundings when they go, rather than staying behind", async () => {
    const page = add('<section><div data-anim="collapse">Notice</div></section>');
    await settle();
    played = [];
    page.remove();
    await settle();
    expect(played).toEqual([]);
    expect(document.body.children).toHaveLength(0);
  });

  it("keeps a math field from starting up again in the picture", async () => {
    const el = add('<div data-anim="pop"><math-field class="w-full">x^2</math-field></div>');
    await settle();
    el.remove();
    await settle();
    expect(el.isConnected).toBe(true);
    expect(el.querySelector("math-field")).toBeNull();
    expect(el.querySelector("span.w-full")).not.toBeNull();
  });

  it("slides a side panel from its own side, the other way round in a right-to-left page", async () => {
    const slide = async (html: string) => {
      played = [];
      add(html);
      await settle();
      return String(played.find((p) => "transform" in p.frames[0]!)!.frames[0]!.transform);
    };
    expect(await slide('<aside data-anim="sheet-end"></aside>')).toBe("translateX(102%)");
    expect(await slide('<aside data-anim="sheet-start"></aside>')).toBe("translateX(-102%)");
    expect(await slide('<aside style="direction: rtl" data-anim="sheet-end"></aside>')).toBe("translateX(-102%)");
  });

  it("grows a menu out of the place that was pressed", async () => {
    const box = vi.spyOn(Element.prototype, "getBoundingClientRect");
    box.mockReturnValue(new DOMRect(100, 50, 200, 300));
    document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: 120, clientY: 20 }));
    const el = add('<div data-anim="pop">Menu</div>');
    await settle();
    expect(el.style.transformOrigin).toBe("20px 0px");
    box.mockRestore();
  });
});
