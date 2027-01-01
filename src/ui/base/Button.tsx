import type { ComponentPropsWithRef } from "react";
import { checkIconOnlyLabel, guardedClick, isUnavailable, type Labelled } from "./behaviour";
import { ButtonContent } from "./ButtonContent";
import { Tooltip } from "./Tooltip";
import { BUTTON_BASE, TARGET } from "./styles";

export type ButtonVariant = "default" | "primary" | "danger" | "quiet";

const VARIANTS: Record<ButtonVariant, string> = {
  // A soft fill with no edge; on a floating bar no fill either (tokens.css, --mc-control).
  default: "border-control-edge bg-control text-fg not-aria-disabled:hover:bg-control-hover",
  // The main action, in `accent`, one to a screen: the only button with any depth.
  primary:
    "border-transparent bg-accent bg-(image:--mc-accent-fill) bg-origin-border text-accent-fg shadow-(--mc-shadow-sm) not-aria-disabled:hover:bg-none not-aria-disabled:hover:bg-accent-strong",
  // Deleting: `danger` words on a pale tint. The words say what happens ("Delete the graph"), so not color alone.
  danger:
    "mc-danger border-(--mc-danger-edge,transparent) bg-(--mc-danger-fill,var(--mc-danger-bg)) text-danger not-aria-disabled:hover:border-danger not-aria-disabled:hover:bg-danger-bg",
  // No fill until hovered: Cancel beside a primary action, and Close in a dialog's corner.
  quiet: "border-transparent bg-transparent text-fg not-aria-disabled:hover:bg-control-hover",
};

const SIZES = {
  /** --mc-size-target: 40px in Compact. */
  target: TARGET,
  /** --mc-size-target-key: 44px in Compact. Done, and the main action in a bar. */
  key: "min-h-(--mc-size-target-key) min-w-(--mc-size-target-key)",
} as const;

export type ButtonProps = Omit<ComponentPropsWithRef<"button">, "children"> &
  Labelled & {
    variant?: ButtonVariant;
    size?: keyof typeof SIZES;
    /** The button's key ("Ctrl + Z"), shown in its tooltip when it's icon-only. */
    shortcut?: string;
    /** What its tooltip says when that is more than its aria-label ("Undo: Resized Oval"). */
    tooltip?: string;
  };

/**
 * A button: words, with an icon if it helps (docs/design-system.md, section 9). At least --mc-size-target
 * tall and wide, so it follows Settings → Button size. `disabled` makes it unavailable with `aria-disabled`
 * (section 7): it stays focusable, ignores clicks, and is shown at 50% opacity.
 */
export function Button(props: ButtonProps) {
  const {
    variant = "default",
    size = "target",
    icon,
    iconOnly,
    children,
    className = "",
    type = "button",
    disabled,
    "aria-disabled": ariaDisabled,
    onClick,
    title,
    shortcut,
    tooltip,
    ...rest
  } = props;
  const label = rest["aria-label"];
  checkIconOnlyLabel("Button", iconOnly, label);
  const unavailable = isUnavailable(disabled, ariaDisabled);
  const button = (
    <button
      type={type}
      className={`${BUTTON_BASE} gap-2 text-(length:--mc-text-base) ${iconOnly ? "px-0" : "px-4"} ${SIZES[size]} ${VARIANTS[variant]} ${className}`}
      aria-disabled={unavailable || undefined}
      onClick={guardedClick(unavailable, onClick)}
      {...rest}
    >
      <ButtonContent icon={icon}>{iconOnly ? null : children}</ButtonContent>
    </button>
  );
  // An icon-only button names itself in a tooltip, on hover and on keyboard focus (Compact UI, Step 2).
  // `title` is the tooltip's words, never the browser's own `title` tooltip.
  const words = title ?? (iconOnly && label ? (tooltip ?? label) : undefined);
  return words ? (
    <Tooltip label={words} shortcut={shortcut}>
      {button}
    </Tooltip>
  ) : (
    button
  );
}
