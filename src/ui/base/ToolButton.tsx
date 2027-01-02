import type { ComponentPropsWithRef, ReactNode } from "react";
import { checkIconOnlyLabel, guardedClick, isUnavailable } from "./behaviour";
import { BUTTON_BASE, TARGET, HOVER, ICON, PRESSED } from "./styles";
import { RESERVE_BOLD } from "./ButtonContent";
import { Thumb } from "./Thumb";
import { Tooltip } from "./Tooltip";

export type ToolButtonProps = Omit<ComponentPropsWithRef<"button">, "children" | "aria-pressed" | "aria-label"> & {
  /** The tool's name, shown under its icon. Always given, so a tool always has a name. */
  label: string;
  /** A shorter form of the name to show under the icon ("Read" for "Read board"): words of `label`, which stays its name. */
  shortLabel?: string;
  /** The tool's icon, shown above its name. Hidden from screen readers: the name is the button's name. */
  icon: ReactNode;
  /** Whether this is the tool in use. One tool at a time is pressed. `null`: not a tool but an action (Add object). */
  pressed: boolean | null;
  /**
   * Called when the tool is chosen (click, Space or Enter). Choosing the tool already in use calls it too
   * and the tool stays pressed: one tool is always in use, so a tool can't be turned off by pressing it again.
   */
  onSelect: () => void;
  /**
   * Hides the name visually where space forces it (a phone held sideways, principle 2). It stays the
   * button's accessible name and becomes its tooltip.
   */
  iconOnly?: boolean;
  /**
   * Shows the name under the icon only with Accessible sizes or Largest (the `names` variant, index.css);
   * in Compact the name is the accessible name and the tooltip. The dock sets this.
   */
  nameBySize?: boolean;
  /** The tool's key ("P"), shown in its tooltip. */
  shortcut?: string;
  /** Where its tooltip opens: above (default), below for a row at the top of the screen, beside it for a column. */
  tooltipPlacement?: "top" | "bottom" | "side";
  /**
   * The bottom dock's look: the tool in use sits on an `accent` marker with its icon in `accent-fg`, as well as
   * `aria-pressed`. The marker slides from tool to tool (Thumb; simply there with Reduce motion).
   */
  look?: "default" | "dock";
};

// The marker is under every tool it passes, so their icons show over it on its way.
const DOCK =
  "relative isolate z-[1] aria-pressed:z-0 focus-visible:z-[2]! aria-pressed:text-accent-fg aria-pressed:font-bold";
const DOCK_THUMB =
  "-inset-(--mc-border-width) rounded-(--mc-radius) bg-accent bg-(image:--mc-accent-fill) shadow-[0_1px_2px_rgb(17_34_84/0.2),0_4px_12px_color-mix(in_srgb,var(--mc-accent)_34%,transparent)]";

/**
 * A tool in the tool dock (docs/design-system.md, section 9): its icon above its name, and `aria-pressed`
 * on the tool in use, as in the prototype's dock. Pressed looks as in section 7. No edge until pressed, as
 * in the prototype, since the dock is one area of tools. The dock sets the width; this sets the minimum.
 */
export function ToolButton(props: ToolButtonProps) {
  const {
    label,
    shortLabel,
    icon,
    pressed,
    onSelect,
    iconOnly,
    nameBySize,
    shortcut,
    tooltipPlacement,
    look = "default",
    className = "",
    type = "button",
    disabled,
    "aria-disabled": ariaDisabled,
    onClick,
    title,
    ...rest
  } = props;
  checkIconOnlyLabel("ToolButton", iconOnly, label);
  const unavailable = isUnavailable(disabled, ariaDisabled);
  const named = !iconOnly && !nameBySize;
  const button = (
    <button
      type={type}
      className={`${BUTTON_BASE} ${TARGET} flex-col gap-1 px-1 py-2 text-center text-(length:--mc-text-sm) border-transparent bg-transparent text-fg ${HOVER} ${look === "dock" ? DOCK : PRESSED} ${className}`}
      aria-label={shortLabel ? label : undefined}
      aria-pressed={pressed ?? undefined}
      aria-disabled={unavailable || undefined}
      onClick={guardedClick(unavailable, onClick, onSelect)}
      {...rest}
    >
      {look === "dock" && pressed ? <Thumb group="dock" className={DOCK_THUMB} /> : null}
      <span aria-hidden="true" className={ICON}>
        {icon}
      </span>
      <span
        data-reserve={shortLabel ?? label}
        className={`${RESERVE_BOLD} ${iconOnly ? "sr-only" : nameBySize ? "sr-only names:not-sr-only" : ""}`}
      >
        {shortLabel ?? label}
      </span>
    </button>
  );
  // `title` is the tooltip's words, never the browser's own `title` tooltip.
  return named && !title ? (
    button
  ) : (
    <Tooltip label={title ?? label} shortcut={shortcut} placement={tooltipPlacement}>
      {button}
    </Tooltip>
  );
}
