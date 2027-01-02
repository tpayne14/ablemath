import { useEffect, useLayoutEffect, useState, type RefObject } from "react";
import type { CanvasController } from "../canvas";
import type { ObjectId, Point } from "../doc/types";
import { useKeyboardInset } from "./math/useKeyboardInset";
import { areaForField, boardSides, visibleBoardArea } from "./visibleBoard";

/**
 * Keeps a math field that is typed on the board, its menu and its object where they can be seen above the math
 * keyboard, or, with none up, above the dock and the other bars along the bottom (so the menu's buttons can always be
 * pressed), and the field on its object. The menu is not flipped above the field: it would cover the object or what is
 * being typed. The board is moved (at once, so typing is never held up by a glide) and the
 * field is put at the object's new place in the same go; the field is never moved off the object by itself.
 *
 * Returns where the editor goes (client pixels) and `overhang`, how far the object reaches below the field, which the
 * menu under the field is pushed down by so it never covers the object (T48). The overhang is worked out from the
 * heights alone: worked out from where they are on screen, it fed back into where the field was put and the field
 * ran away up the screen while the board crept after it (the owner's report, 1 January 2027).
 */
export function useKeepAboveKeyboard(options: {
  canvas: RefObject<CanvasController | null> | undefined;
  /** The box that holds the field and its menu. */
  holder: RefObject<HTMLElement | null>;
  /** The field's top left corner, on the board. */
  position: Point;
  at: { x: number; y: number };
  objectId?: ObjectId | undefined;
  /** How far below `position` the field starts, in screen pixels (a calculator's input line). */
  below?: number;
  /** Room to keep under it all as well, in screen pixels (a bar that hangs under the object by itself). */
  spare?: number;
}): { pos: { x: number; y: number }; overhang: number } {
  const { canvas, holder, position, at, objectId, below: lower = 0, spare = 0 } = options;
  const keyboardInset = useKeyboardInset();
  const [pos, setPos] = useState(at);
  const [overhang, setOverhang] = useState(0);
  // How tall the field and its menu are (they grow with the button size and what is typed).
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    const el = holder.current;
    if (!el) return;
    const measure = () => {
      setHeight(Math.ceil(el.getBoundingClientRect().height));
      // A system's functions are one group: together they cover the object.
      const field = el.querySelector("[role=group]:has(math-field)") ?? el.querySelector("math-field");
      const box = objectId ? canvas?.current?.screenBounds(objectId) : null;
      const under = field && box ? box.height - field.getBoundingClientRect().height : 0;
      setOverhang(under > 0 ? Math.ceil(under) + 8 : 0);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [canvas, holder, objectId]);
  useLayoutEffect(() => {
    const c = canvas?.current;
    const el = holder.current;
    if (!c || !el || !height) return;
    const show = () => {
      const here = c.toClient(position);
      const object = objectId ? c.screenBounds(objectId) : null;
      const box = {
        left: Math.min(here.x, object?.left ?? here.x),
        top: Math.min(here.y + lower, object?.top ?? here.y + lower),
        right: Math.max(here.x + el.getBoundingClientRect().width, object ? object.left + object.width : 0),
        bottom: Math.max(here.y + lower + height, object ? object.top + object.height : 0) + spare,
      };
      // The controls at the two sides don't count: what is typed lies over them, so it never jumps sideways for them.
      const seen = keyboardInset ? visibleBoardArea() : null;
      const area = seen ? { ...seen, ...boardSides() } : areaForField(box);
      if (area) c.bringIntoView(box, area, { zoom: false, atOnce: true });
      const now = c.toClient(position);
      setPos((was) => (Math.abs(was.x - now.x) < 0.5 && Math.abs(was.y - now.y) < 0.5 ? was : now));
    };
    show();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- when the editor opens or changes height, or the keyboard comes
  }, [keyboardInset, height]);
  // A turned phone or a resized window moves the board's corner: the field goes with it.
  useEffect(() => {
    const follow = () => {
      const now = canvas?.current?.toClient(position);
      if (now) setPos(now);
    };
    window.addEventListener("resize", follow);
    return () => window.removeEventListener("resize", follow);
  }, [canvas, position]);
  return { pos, overhang };
}
