import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Check, Keyboard, X } from "lucide-react";
import { useScan } from "../../access/scanState";
import { isTypingTarget, keyName } from "../../access/scanning";
import { doneTyping, showKeyboard } from "../../access/typing";
import { useSettings } from "../../settings/settings";
import { keyboardTarget, useBigKeyboard } from "../math/bigKeyboard";
import { Button } from "../base";
import { ISLAND, KEY } from "../base/styles";
import { ON_MAC } from "../hints";
import { raise } from "../topLayer";
import { placeClear, type Box } from "./panelPlacement";
import { placeScanPanel } from "./scanPlace";

/**
 * The scanning panel (roadmap 2.2): shown while switch scanning is on. It says where the ring is, and holds the
 * two items every level ends with: Back (one level up, not at the top) and Exit scanning. They are real buttons, so
 * a mouse or a finger can press them too; the scanner finds them by `data-scan-back` and `data-scan-exit`.
 */
export function ScanPanel() {
  const mode = useSettings((s) => s.scanning);
  if (mode === "off") return null;
  return (
    <>
      <TopPanel />
      <TypingPanel />
    </>
  );
}

const spotOf = (el: Element) => el.getBoundingClientRect();
/** On screen and able to be pressed: not under an open mode or dialog, and not put away. */
const inUse = (el: Element) => !el.closest("[inert]") && el.getBoundingClientRect().width > 0;
/** The menu that is open, in the browser's top layer as this panel is. */
function openMenu(panel: Element) {
  try {
    const open = [...document.querySelectorAll(":popover-open:not(.mc-raised)")].filter(
      (el) => el !== panel && el.getBoundingClientRect().width > 0,
    );
    const last = open.at(-1);
    return last ? spotOf(last) : null;
  } catch {
    return null;
  }
}
const lastInUse = (selector: string) => [...document.querySelectorAll(selector)].filter(inUse).at(-1) ?? null;

/**
 * Where the ring is, with Back and Exit scanning. It stands at the end of the top row, in one place on the board, in a
 * mode and over a dialog (`placeScanPanel`), and it is always the same width, so nothing in it jumps as the ring moves:
 * the name has room for two lines, and Back keeps its room at the top level, where there is nowhere to go back to.
 */
function TopPanel() {
  const { state, controls } = useScan();
  const scanning = useSettings((s) => s.scanning);
  const next = useSettings((s) => s.scanKeyNext);
  const select = useSettings((s) => s.scanKeySelect);
  const panel = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = panel.current;
    if (!el) return;
    const place = () => {
      raise(el);
      const dialog = document.querySelector("dialog[open]");
      const anchor = dialog ? null : lastInUse("[data-scan-anchor]");
      const to = placeScanPanel({
        size: { width: el.offsetWidth, height: el.offsetHeight },
        anchor: anchor && spotOf(anchor),
        row: [...document.querySelectorAll("[data-scan-clear]")].filter(inUse).map(spotOf),
        window: { width: window.innerWidth, height: window.innerHeight },
        foot: useBigKeyboard.getState().height,
        popup: openMenu(el),
      });
      setAt((was) => (was && was.left === to.left && was.top === to.top ? was : to));
      // In the top row, the hint beside it keeps clear of it (TopCorners, ModeTop); over a dialog, the dialog ends above
      // it (index.css).
      const inRow = anchor !== null && to.top < spotOf(anchor).bottom;
      const root = document.documentElement.style;
      root.setProperty("--mc-scan-room", inRow ? `${el.offsetWidth + 8}px` : "0px");
      if (dialog) root.setProperty("--mc-scan-foot", `${el.offsetHeight + 16}px`);
      else root.removeProperty("--mc-scan-foot");
    };
    place();
    // A mode, a dialog or a wider command field comes and goes without a word to this panel.
    const timer = setInterval(place, 120);
    window.addEventListener("resize", place);
    return () => {
      clearInterval(timer);
      window.removeEventListener("resize", place);
    };
  }, [state]);
  useEffect(
    () => () => {
      for (const name of ["--mc-scan-room", "--mc-scan-foot"]) document.documentElement.style.removeProperty(name);
    },
    [],
  );
  // On the page itself: under a mode the board and what is drawn with it can't be pressed.
  return createPortal(
    <div
      ref={panel}
      role="group"
      aria-label="Switch scanning"
      data-scan-skip=""
      data-testid="scan-panel"
      data-anim="drop"
      className={`${ISLAND} mc-raised pointer-events-auto fixed z-(--mc-z-toast) items-center ps-3!`}
      style={at ? { left: at.left, top: at.top } : { visibility: "hidden", left: 0, top: 0 }}
    >
      <span className="flex w-36 flex-col justify-center leading-tight">
        <span
          className="line-clamp-2 text-(length:--mc-text-sm) font-semibold"
          data-testid="scan-label"
          data-kind={state.kind ?? undefined}
        >
          {state.active ? state.label : "Scanning is stopped"}
        </span>
        {state.active ? null : (
          <span className="text-(length:--mc-text-sm) text-muted">
            Press {keyName(scanning === "two" ? next : select)} to start
          </span>
        )}
      </span>
      <Button
        data-scan-back=""
        variant="quiet"
        icon={<ArrowLeft size={20} />}
        className={state.depth > 0 ? "" : "invisible"}
        onClick={() => controls.back?.()}
      >
        Back
      </Button>
      <Button
        data-scan-exit=""
        variant="quiet"
        icon={<X size={20} />}
        aria-label="Exit scanning"
        disabled={!state.active}
        onClick={() => controls.exit?.()}
      >
        Exit
      </Button>
    </div>,
    document.body,
  );
}

/** A press on the panel leaves the focus in the box. */
const keepFocus = (e: { preventDefault(): void }) => e.preventDefault();

const plain = (r: DOMRect): Box => ({ left: r.left, top: r.top, width: r.width, height: r.height });
/** Every bar a panel beside a box keeps clear of: the editor's own, the dock, the context bar, a mode's panels. */
const BARS = "[data-floating-bar], [data-typing-island], [data-canvas-bar=top]";

/** The box being typed in, as a whole (its math field or text editor), and the solving card around it, if any. */
function boxOf(el: Element | null) {
  const box = el?.closest("math-field,.mc-text-editor,textarea,input") ?? el;
  const r = box?.getBoundingClientRect();
  if (!r || r.width <= 0) return null;
  // While solving step by step the lines stand over the box: the panel goes around the whole card.
  const card = el?.closest("[data-solving]")?.getBoundingClientRect();
  return card && card.width > 0 ? plain(card) : plain(r);
}

/**
 * Places a panel beside the box being typed in, clear of every floating bar (the editor's bar, the dock, the context
 * bar) and of the on-screen keyboard: measured once it is drawn, and again while it is up, since the bars come and go
 * and the editor may lift above the keyboard.
 */
function useBesideField(on: boolean) {
  const panel = useRef<HTMLDivElement>(null);
  const keyboardHeight = useBigKeyboard((s) => s.height);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = panel.current;
    if (!on || !el) return;
    const place = () => {
      const active = document.activeElement;
      const field = active && isTypingTarget(active) ? boxOf(active) : null;
      if (!field) return;
      const avoid = [...document.querySelectorAll<HTMLElement>(BARS)]
        .filter(
          (bar) =>
            bar !== el && !el.contains(bar) && !bar.contains(el) && getComputedStyle(bar).visibility !== "hidden",
        )
        .map((bar) => bar.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0)
        .map(plain);
      // The object being edited (its equation hides under the field) is not covered either (T48).
      for (const object of document.querySelectorAll(
        ".mc-objects > [data-editing], .mc-board-html > .mc-text-math[data-editing]",
      )) {
        const r = object.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) avoid.push(plain(r));
      }
      const next = placeClear(
        { width: el.offsetWidth, height: el.offsetHeight },
        field,
        avoid,
        { width: window.innerWidth, height: window.innerHeight },
        window.innerHeight - keyboardHeight - 8,
      );
      setAt((was) => (was && was.left === next.left && was.top === next.top ? was : next));
    };
    place();
    const timer = setInterval(place, 250);
    window.addEventListener("resize", place);
    return () => {
      clearInterval(timer);
      window.removeEventListener("resize", place);
    };
  }, [on, keyboardHeight]);
  return { panel, style: at ? { left: at.left, top: at.top } : ({ visibility: "hidden", left: 0, top: 0 } as const) };
}

/** A panel for what is typed in a dialog is inside it: the page behind a dialog can't be pressed or seen over it. */
const hostOf = () => document.activeElement?.closest("dialog") ?? document.body;

/** A key shown on a button that has one. */
const Cap = ({ children }: { children: string }) => (
  <kbd aria-hidden="true" className={`${KEY} text-muted`}>
    {children}
  </kbd>
);

const TYPING = `${ISLAND} pointer-events-auto fixed z-(--mc-z-top) items-center`;

/**
 * The panel beside a text or math box being typed in (Step M5), so a switch user is never stuck in it: Done typing
 * (Escape) and Keyboard (Alt + K). The ring moves over them, and the switch chooses with Alt held, since the plain
 * keys type; the panel says which keys. Clicking it doesn't take the focus out of the box.
 */
function TypingPanel() {
  const { state, field, ownBar } = useScan();
  const on = state.typing && field !== null && !ownBar;
  return on ? <TypingIsland /> : null;
}

function TypingIsland() {
  const scanning = useSettings((s) => s.scanning);
  const next = useSettings((s) => s.scanKeyNext);
  const select = useSettings((s) => s.scanKeySelect);
  const typingKeys = useSettings((s) => s.typingKeys);
  const { panel, style } = useBesideField(true);
  const [host] = useState(hostOf);
  const alt = typingKeys === "type" ? "Hold Alt and press " : "Press ";
  const how =
    scanning === "two"
      ? `${alt}${keyName(next)} to move, ${keyName(select)} to choose.`
      : `${alt}${keyName(select)} to choose.`;
  return createPortal(
    <div
      ref={panel}
      role="group"
      aria-label="Typing"
      data-scan-typing=""
      data-testid="typing-panel"
      data-anim="rise"
      className={`${TYPING} max-w-[calc(100vw-1rem)] flex-col items-stretch!`}
      style={style}
    >
      <div className="flex flex-wrap gap-(--mc-size-gap)">
        <Button variant="quiet" icon={<Check size={20} />} onMouseDown={keepFocus} onClick={doneTyping}>
          Done typing <Cap>Esc</Cap>
        </Button>
        <Button variant="quiet" icon={<Keyboard size={20} />} onMouseDown={keepFocus} onClick={showKeyboard}>
          Keyboard <Cap>{ON_MAC ? "⌥ K" : "Alt K"}</Cap>
        </Button>
      </div>
      <p className="m-0 px-2 pb-0.5 text-(length:--mc-text-sm) text-muted">{how}</p>
    </div>,
    host,
  );
}

/**
 * The same small panel for someone who uses dwell and not scanning: while a box is being typed in, a Keyboard button
 * beside it opens the big-key keyboard (or MathLive's), pressed by resting the pointer on it. A math editor's own bar has
 * a Keyboard button already (with its name while dwell is on, so there is more of it to rest on), so there is no panel
 * beside that. With scanning on, the typing panel is shown instead.
 */
export function DwellKeyboardPanel() {
  const dwell = useSettings((s) => s.dwell);
  const scanning = useSettings((s) => s.scanning);
  const on = dwell && scanning === "off";
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!on) return;
    const read = () => {
      const el = document.activeElement;
      const bar = [...document.querySelectorAll("[data-typing-island] [data-math-keyboard]")].some(
        (b) => b.getBoundingClientRect().width > 0,
      );
      setTyping(Boolean(el && isTypingTarget(el) && keyboardTarget(el) && !bar));
    };
    // An editor's bar is drawn a moment after its box takes the focus, and goes a moment after it loses it.
    const later = () => setTimeout(read, 50);
    later();
    document.addEventListener("focusin", later);
    document.addEventListener("focusout", later);
    return () => {
      document.removeEventListener("focusin", later);
      document.removeEventListener("focusout", later);
      setTyping(false);
    };
  }, [on]);
  return on && typing ? <DwellIsland /> : null;
}

function DwellIsland() {
  const { panel, style } = useBesideField(true);
  const [host] = useState(hostOf);
  return createPortal(
    <div
      ref={panel}
      role="group"
      aria-label="Typing"
      data-testid="dwell-typing-panel"
      data-anim="rise"
      className={TYPING}
      style={style}
    >
      <Button variant="quiet" icon={<Keyboard size={20} />} onMouseDown={keepFocus} onClick={showKeyboard}>
        Keyboard
      </Button>
    </div>,
    host,
  );
}
