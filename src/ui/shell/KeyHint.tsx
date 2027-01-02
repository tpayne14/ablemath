import { useLayoutEffect, useRef } from "react";
import { DWELL_HINT, hintFor, scanningHint, shortHint, touchHintFor, type Hint, type HintContext } from "../hints";
import { useConnectMode } from "../connectMode";
import { useSettings, useMediaQuery } from "../../settings/settings";
import { KEY } from "../base/styles";
import { useScan } from "../../access/scanState";

/**
 * A key hint (docs/design-system.md, "Key hint"): one quiet line saying how to use what's in hand. No box,
 * no shadow; `--mc-hint` text at --mc-text-sm (`--mc-fg` with Accessible sizes) with the keys in regular weight; parts separated by " · ". `aria-hidden`,
 * because the same help is in the labels and #canvas-help. It never takes the pointer.
 */
export function KeyHint({
  hint,
  className = "",
  testId,
  oneLine = false,
}: {
  hint: Hint;
  className?: string;
  testId?: string;
  /** Keep to one line: the parts that don't fit are left out whole, last ones first, so nothing is ever cut off. */
  oneLine?: boolean;
}) {
  const box = useRef<HTMLParagraphElement>(null);
  // A part that has no room wraps to a second line: it is hidden whole, and again when the room or the font changes.
  useLayoutEffect(() => {
    const line = box.current;
    if (!oneLine || !line) return;
    const parts = [...line.children] as HTMLElement[];
    const show = () => {
      const top = parts[0]?.offsetTop ?? 0;
      for (const p of parts) p.style.visibility = p.offsetTop > top || p.offsetWidth > line.clientWidth ? "hidden" : "";
    };
    show();
    if (typeof ResizeObserver === "undefined") return;
    const sizes = new ResizeObserver(show);
    for (const el of [line, ...parts]) sizes.observe(el);
    return () => sizes.disconnect();
  }, [oneLine, hint]);
  const part = oneLine ? "inline-flex h-7 items-center whitespace-pre" : "contents";
  const line = oneLine ? "flex h-7 flex-wrap justify-center overflow-hidden" : "";
  return (
    <p
      ref={box}
      aria-hidden="true"
      data-testid={testId}
      data-one-line={oneLine ? "" : undefined}
      className={`mc-key-hint pointer-events-none text-center text-(length:--mc-text-sm) text-(color:--mc-hint) names:text-fg ${line} ${className}`}
    >
      {hint.map((p, i) => (
        <span key={i} className={part}>
          {i ? " · " : null}
          {p.key ? <kbd className={KEY}>{p.key}</kbd> : null}
          {p.key ? ` ${p.text}` : p.text}
        </span>
      ))}
    </p>
  );
}

/** While one end of a connection is chosen (Track N, step N2): what to do next. */
const CONNECTING_HINT: Hint = [{ text: "Tap the other end, marked +" }, { key: "Esc", text: "to cancel" }];

/** While a function label beside a graph has the focus: how to move it. */
const LABEL_HINT: Hint = [
  { key: "Arrows", text: "move the label along its side" },
  { key: "M", text: "to the next side" },
  { text: "Or drag it" },
];

/**
 * The shell's hint, in the top row between the two corner islands (owner's review, 8 December 2026), or on a phone on a
 * line of its own under them. At most three things, the most useful first, and as many as there is room for. It follows the context the shell gives it, fades with --mc-duration, and goes while the command
 * field, a menu or a dialog is open (index.css) or when the Key hints setting is off.
 */
export function ShellKeyHint({ context }: { context: HintContext | null }) {
  const on = useSettings((s) => s.keyHints);
  // A phone or tablet with only touch has no keys: the hint says what a finger does.
  const touchOnly = useMediaQuery("(pointer: coarse) and (hover: none)");
  const dwell = useSettings((s) => s.dwell);
  const connecting = useConnectMode((s) => s.from !== null);
  const labelFocused = useConnectMode((s) => s.labelFocused);
  const onWire = useConnectMode((s) => s.wire !== null);
  const own = connecting
    ? CONNECTING_HINT
    : labelFocused
      ? LABEL_HINT
      : onWire
        ? touchOnly
          ? touchHintFor({ kind: "wire" })
          : hintFor({ kind: "wire" })
        : context
          ? touchOnly
            ? touchHintFor(context)
            : hintFor(context)
          : null;
  // With dwell on, the line starts by saying how to press (the keys are still there to read after it).
  const scanning = useSettings((s) => s.scanning);
  const nextKey = useSettings((s) => s.scanKeyNext);
  const selectKey = useSettings((s) => s.scanKeySelect);
  const typingKeys = useSettings((s) => s.typingKeys);
  const typing = useScan((s) => s.state.typing);
  const phone = useMediaQuery("(width < 48rem)");
  const scan = scanning === "off" ? [] : scanningHint(scanning, nextKey, selectKey, typing && typingKeys === "type");
  const tips = own && shortHint(own);
  const hint = dwell || scan.length ? [...scan, ...(dwell ? DWELL_HINT : []), ...(tips ?? [])] : tips;
  // On a phone the scanning panel stands where the hint would.
  if (!on || !hint || (scan.length && phone)) return null;
  return <KeyHint hint={hint} oneLine className="relative z-(--mc-z-hint) -my-1 mx-auto" testId="key-hint" />;
}
