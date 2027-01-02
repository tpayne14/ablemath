import { Check } from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { Button } from "../base";
import { ISLAND } from "../base/styles";
import { boardSides, screenFoot, visibleBoardArea } from "../visibleBoard";

/** The room kept between an editor's field or bar and the edge of the board, and between a bar and what it is for. */
const EDGE = 8;

/**
 * How far to move something that starts at `left` on screen, so all of it stays on the board (0 when it fits where it
 * is): a field or a bar near the right edge slides left rather than run off it, as it grows with what is typed too. Put
 * it on the element as `translate`.
 */
export function useStayOnBoard(ref: RefObject<HTMLElement | null>, left: number): number {
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const sides = boardSides();
      const to = Math.max(sides.left + EDGE, Math.min(left, sides.right - EDGE - el.offsetWidth));
      setShift(Math.round(to - left));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [ref, left]);
  return shift;
}

/** A hairline between two groups of a bar. */
export const BarDivider = ({ className = "" }: { className?: string }) => (
  <span aria-hidden="true" className={`mx-0.5 w-px self-stretch bg-line ${className}`} />
);

/** How wide a row of things is when nothing in it is squeezed or wrapped, with `gap` between them. */
function naturalWidth(row: HTMLElement | null, gap: number): number {
  const things = ([...(row?.children ?? [])] as HTMLElement[]).filter((el) => el.offsetWidth > 0);
  // Those that share out a row of their own now are measured at their own width, so the bar can go back to one row.
  for (const el of things) el.style.flex = "none";
  const width = things.reduce((n, el, i) => {
    const { marginLeft, marginRight } = getComputedStyle(el);
    return n + el.offsetWidth + (parseFloat(marginLeft) || 0) + (parseFloat(marginRight) || 0) + (i ? gap : 0);
  }, 0);
  for (const el of things) el.style.flex = "";
  return width;
}

/**
 * The one bar every math editor has under it (a formula, a system, the calculator, a table, grid math): what is hard to
 * type, then what belongs to that editor (`more`), then Done at its end. Where that is wider than the screen it is two
 * rows: Done goes up to the end of the first, so it is always in the same place and in sight, and `more` shares out the
 * second. On a phone, where Done doesn't fit beside the keys, it ends the second row; and with the largest buttons,
 * where no row fits, they wrap.
 * Pressing it never takes the focus from the field.
 */
export function EditorBar({
  label,
  role = "toolbar",
  onDone,
  status,
  more,
  children,
  className = "",
  ...rest
}: {
  label: string;
  role?: "toolbar" | "group";
  /** Finishes the editor. Left out, the bar has no Done (moving a term, which ends with Place here or Cancel). */
  onDone?: (() => void) | undefined;
  /** A line of words above the buttons: what is being done. */
  status?: ReactNode;
  /** The editor's own actions. */
  more?: ReactNode;
  children: ReactNode;
} & Omit<ComponentPropsWithoutRef<"div">, "role" | "children">) {
  const bar = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLDivElement>(null);
  const second = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<"row" | "rows" | "foot" | "wrap">("row");
  // Measured from the buttons themselves, so it holds for every button size, text size and number of actions.
  useLayoutEffect(() => {
    const measure = () => {
      const sides = boardSides();
      // What the buttons can have: the screen, less the margins, or less where what holds the bar keeps it narrower
      // (while solving on a phone); then the bar's own padding and its edge.
      const held = bar.current?.parentElement ? getComputedStyle(bar.current.parentElement).maxWidth : "";
      const room =
        Math.min(sides.right - sides.left - 2 * EDGE, held.endsWith("px") ? parseFloat(held) : Infinity) - 16;
      const between = end.current ?? first.current;
      const gap = between?.parentElement ? parseFloat(getComputedStyle(between.parentElement).columnGap) || 0 : 0;
      const keys = naturalWidth(first.current, gap);
      const own = naturalWidth(second.current, gap);
      const done = naturalWidth(end.current, gap);
      // The line between two parts, with its margins and a gap on each side.
      const line = 5 + 2 * gap;
      const top = keys + (done ? line + done : 0);
      setFit(
        top + (own ? line + own : 0) <= room
          ? "row"
          : top <= room
            ? "rows"
            : own && done && keys <= room && own + line + done <= room
              ? "foot"
              : "wrap",
      );
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(measure);
    if (bar.current) watch.observe(bar.current);
    window.addEventListener("resize", measure);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [more]);
  const gap = "gap-(--mc-size-gap)";
  return (
    // The role is a toolbar's or a group's; the press it looks at is only kept from moving the focus.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      // A press on the bar must not take the focus from what is being typed in.
      onMouseDown={(e) => e.preventDefault()}
      {...rest}
      ref={bar}
      role={role}
      aria-label={label}
      data-typing-island=""
      data-fit={fit}
      className={`${ISLAND} w-max max-w-full flex-col items-stretch! ${className}`}
    >
      {status}
      <div className={`flex items-center ${gap} ${fit === "row" ? "" : "flex-wrap"}`}>
        <div
          ref={first}
          // Wrapping, the keys and Done are one run of buttons.
          className={
            fit === "wrap"
              ? "contents"
              : `flex min-w-0 items-center *:shrink-0 ${gap} ${fit === "rows" ? "flex-1" : fit === "foot" ? "basis-full justify-between" : ""}`
          }
        >
          {children}
        </div>
        {more ? (
          <>
            {fit === "row" ? <BarDivider /> : null}
            <div
              ref={second}
              className={`flex items-center ${gap} ${
                fit === "row"
                  ? "*:shrink-0"
                  : fit === "foot"
                    ? "min-w-0 flex-1 *:flex-1"
                    : "order-last basis-full flex-wrap border-0 border-t border-solid border-line pt-(--mc-inset) *:flex-1"
              }`}
            >
              {more}
            </div>
          </>
        ) : null}
        {onDone ? (
          <>
            {fit === "wrap" ? null : <BarDivider />}
            <div ref={end} className="ms-auto flex shrink-0">
              <Button
                variant="primary"
                icon={<Check size={18} />}
                data-typing-done=""
                // A phone's bar keeps the word and leaves out the check mark beside it.
                className="max-[30rem]:[&>span]:hidden"
                onClick={onDone}
              >
                Done
              </Button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

/** What a bar hangs under, as it is on screen now. */
type Under = () => { left: number; top: number; bottom: number } | null;

/** How often what stands round the board (the dock, a keyboard, a panel) is looked at again while nothing else moves. */
const LOOK_AGAIN_MS = 200;

/**
 * Holds a bar under something on the board, at one size on the screen whatever the zoom: it follows the thing as the
 * board moves, and it always stays on screen, clear of the keyboard and the Board panel. With no room between the thing
 * and the dock it goes above the thing, and with none there either it lies over the dock.
 *
 * `layer`: where it is drawn. "top" keeps it where it is in the page (so Tab reaches it after what it is for) in the
 * browser's top layer; "page" puts it on the page itself, out of the board's own zoom and colors; "here" leaves it be.
 */
export function UnderBar({
  under,
  headroom = 0,
  layer = "here",
  children,
  ...rest
}: {
  under: Under;
  /** What stands above the thing (a table's grip): a bar that goes above it clears this too. */
  headroom?: number;
  layer?: "top" | "page" | "here";
  children: ReactNode;
} & Omit<ComponentPropsWithoutRef<"div">, "children">) {
  const ref = useRef<HTMLDivElement>(null);
  const place = useRef({ under, headroom });
  useEffect(() => {
    place.current = { under, headroom };
  });
  useLayoutEffect(() => {
    const el = ref.current;
    if (layer !== "top" || !el || typeof el.showPopover !== "function") return;
    try {
      el.popover = "manual";
      el.showPopover();
    } catch {
      // A browser without the Popover API: it stays a plain fixed layer.
    }
  }, [layer]);
  useLayoutEffect(() => {
    let frame = 0;
    let looked = -Infinity;
    let was = "";
    let area = { left: 0, right: 0, top: 0, bottom: 0, foot: 0 };
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const el = ref.current;
      const box = place.current.under();
      if (!el || !box) return;
      const now = performance.now();
      if (now - looked > LOOK_AGAIN_MS) {
        looked = now;
        const seen = visibleBoardArea();
        area = {
          ...boardSides(),
          top: seen?.top ?? 0,
          bottom: seen?.bottom ?? window.innerHeight,
          foot: screenFoot(),
        };
      }
      const { offsetWidth: width, offsetHeight: height } = el;
      const key = [box.left, box.top, box.bottom, width, height, ...Object.values(area)].map(Math.round).join();
      if (key === was) return;
      was = key;
      const left = Math.max(area.left + EDGE, Math.min(box.left, area.right - EDGE - width));
      const below = box.bottom + EDGE;
      const above = box.top - place.current.headroom - EDGE - height;
      const top =
        below + height <= area.bottom
          ? Math.max(below, area.top)
          : above >= area.top
            ? above
            : // No room either way (the largest buttons on a small screen): over the controls along the bottom, which
              // are of no use while typing, rather than over what is typed.
              Math.max(area.top, Math.min(below, area.foot - height));
      el.style.left = `${Math.round(left)}px`;
      el.style.top = `${Math.round(top)}px`;
      el.style.maxWidth = `${Math.round(area.right - area.left - 2 * EDGE)}px`;
      el.style.visibility = "visible";
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, []);
  const bar = (
    <div
      data-floating-bar=""
      data-anim="rise"
      {...rest}
      ref={ref}
      className="fixed inset-auto z-(--mc-z-drawer) m-0 w-max overflow-visible border-0 bg-transparent p-0 text-fg"
      style={{ left: 0, top: 0, visibility: "hidden" }}
    >
      {children}
    </div>
  );
  return layer === "page" ? createPortal(bar, document.body) : bar;
}
