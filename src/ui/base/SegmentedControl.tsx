import {
  useId,
  useRef,
  type ComponentPropsWithRef,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { stepIndex } from "./behaviour";
import { BoldReserve } from "./ButtonContent";
import { FOCUS_RING, ICON, TRAY } from "./styles";
import { Thumb } from "./Thumb";

export type SegmentedOption<T extends string = string> = {
  value: T;
  /** The words on the segment, and its name. Always given: a segment never has an icon alone (principle 2). */
  label: string;
  /** A longer name, where the words on it are cut short: "1.5 seconds" for "1.5 s". It starts with what is seen. */
  name?: string;
  /** An icon beside the words, if it helps. Hidden from screen readers. */
  icon?: ReactNode;
  /** A picture of the choice, over the words (a theme): the segments become cards. Hidden from screen readers. */
  picture?: ReactNode;
  /** Styles for the words, e.g. a font choice shown in that font. */
  style?: CSSProperties;
  /** This choice can't be made now. It stays in place, at 50% opacity, and arrow keys pass over it. */
  disabled?: boolean;
};

/** What the choice is about, read by screen readers: words given here, or a visible label's id. */
type GroupLabel = { label: string; "aria-labelledby"?: never } | { "aria-labelledby": string; label?: never };

export type SegmentedControlProps<T extends string = string> = Omit<
  ComponentPropsWithRef<"div">,
  "role" | "aria-label" | "aria-labelledby" | "children" | "onChange" | "defaultValue"
> &
  GroupLabel & {
    /** Two to five short choices, in order. */
    options: readonly SegmentedOption<T>[];
    /** The chosen value. Controlled: the control only asks for a change, through `onValueChange`. */
    value: NoInfer<T>;
    /** Called with the newly chosen value (click, Space, or an arrow key, Home or End). */
    onValueChange: (value: NoInfer<T>) => void;
    /** The whole control is unavailable: shown at 50% opacity, still focusable, and nothing changes. */
    disabled?: boolean;
  };

const KEY_STEPS: Record<string, 1 | -1> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * Two to four choices joined, like Student / Teacher (docs/design-system.md, section 9).
 *
 * ARIA: a radio group, as section 9 says. It is one choice of several, and a radio group says so ("Mode,
 * radio group, Student, 1 of 2, checked"), where a row of aria-pressed buttons (the prototype's markup)
 * would read as independent toggles. So: `role="radiogroup"` with `role="radio"` and `aria-checked` on each
 * segment, one tab stop (roving tabindex, on the chosen segment), and arrow keys move AND choose, wrapping,
 * with Home and End for the first and last. Space (and Enter, since each segment is a native button)
 * chooses the focused segment. Arrow keys pass over unavailable choices.
 *
 * Looks (sections 5 and 7): the parts sit in one `surface-2` tray, each at least --mc-size-target. The chosen part is a
 * raised marker on the page's background with a thin `accent` ring, its words heavier, so not color alone; the marker
 * slides to the next choice (Thumb). The parts share the row, and take a second one when they can't all fit in it (big
 * text on a phone) rather than spilling out; a part wider than the row by itself wraps its own words.
 */
export function SegmentedControl<T extends string>(props: SegmentedControlProps<T>) {
  const { options, value, onValueChange, disabled = false, label, className = "", ...rest } = props;
  const segments = useRef<(HTMLButtonElement | null)[]>([]);
  const group = useId();
  checkOptionCount(options.length);

  const canUse = (index: number) => !disabled && !options[index]?.disabled;
  const chosen = options.findIndex((o) => o.value === value);
  // The one tab stop: the chosen segment, or else the first that can be chosen, or else the first.
  const tabStop = chosen >= 0 ? chosen : Math.max(0, stepIndex(options.length, -1, 1, canUse));

  const choose = (index: number) => {
    const option = options[index];
    if (!option || !canUse(index)) return;
    if (option.value !== value) onValueChange(option.value);
  };

  // On each segment, not the group: the group itself isn't focusable.
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, from: number) => {
    if (disabled) return;
    const step = KEY_STEPS[event.key];
    let to: number;
    if (step) to = stepIndex(options.length, from, step, canUse);
    else if (event.key === "Home") to = stepIndex(options.length, -1, 1, canUse);
    else if (event.key === "End") to = stepIndex(options.length, options.length, -1, canUse);
    else return;
    event.preventDefault();
    if (to < 0 || to >= options.length || !canUse(to)) return;
    segments.current[to]?.focus();
    choose(to);
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      className={`inline-flex max-w-full flex-wrap gap-0.5 ${TRAY} aria-disabled:opacity-50 ${className}`}
      {...rest}
    >
      {options.map((option, index) => {
        const checked = index === chosen;
        const unavailable = disabled || Boolean(option.disabled);
        return (
          <button
            key={option.value}
            ref={(el) => {
              segments.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={option.name}
            aria-disabled={unavailable || undefined}
            tabIndex={index === tabStop ? 0 : -1}
            style={option.style}
            onClick={() => choose(index)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={[
              "relative isolate z-[1] inline-flex max-w-full min-w-(--mc-size-target) flex-auto items-center justify-center gap-2 border-0 bg-transparent px-3 py-1.5 text-center font-sans leading-tight text-(length:--mc-text-sm) text-muted [overflow-wrap:anywhere]",
              // Each part is a whole target; the tray's padding and edge go round them.
              "min-h-(--mc-size-target) rounded-(--mc-radius)",
              "transition-[color] duration-(--mc-duration-fast) ease-(--mc-ease)",
              FOCUS_RING,
              // The ring is drawn over the neighbors rather than under them.
              "focus-visible:z-10",
              // The chosen part sits lowest, so its marker passes under the others' words as it slides.
              "aria-checked:z-0 aria-checked:font-bold aria-checked:text-fg",
              "not-aria-disabled:not-aria-checked:hover:text-fg",
              "aria-disabled:cursor-not-allowed",
              option.picture ? "flex-col p-1.5!" : "",
              // A whole unavailable control is dimmed once, on the group, not again on each part.
              option.disabled && !disabled ? "opacity-50" : "",
            ].join(" ")}
          >
            {checked ? (
              <Thumb
                group={group}
                className="inset-0 rounded-(--mc-radius) bg-(--mc-thumb) shadow-[inset_0_0_0_1.5px_var(--mc-accent),var(--mc-shadow-sm)]"
              />
            ) : null}
            {option.picture ? (
              <span aria-hidden="true" className="block w-full">
                {option.picture}
              </span>
            ) : null}
            {option.icon ? (
              <span aria-hidden="true" className={ICON}>
                {option.icon}
              </span>
            ) : null}
            <BoldReserve>{option.label}</BoldReserve>
          </button>
        );
      })}
    </div>
  );
}

/** Warns in development when a segmented control has fewer than two or more than four choices (section 9). */
function checkOptionCount(count: number) {
  if (import.meta.env.DEV && (count < 2 || count > 5)) {
    console.error(
      `SegmentedControl: has ${count} choices; it's for two to five short ones (docs/design-system.md, section 9). Use a menu or radio list for more.`,
    );
  }
}
