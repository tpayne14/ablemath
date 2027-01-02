/**
 * The Tailwind classes the base buttons share (docs/design-system.md, sections 5 to 7). Every value is a
 * design token (src/design/tokens.css), read through its CSS variable or its Tailwind color (bg-surface…).
 */

/** Motion for hover and press: --mc-duration-fast. Reduce motion makes it instant (index.css, data-motion). */
export const TRANSITION =
  "transition-[background-color,border-color,color,box-shadow,scale] duration-(--mc-duration-fast) ease-(--mc-ease)";

/** A button gives a little while it is held down (--mc-press; 1, so not at all, with Reduce motion). */
export const PRESS = "not-aria-disabled:active:scale-(--mc-press)";

/**
 * Focus: a ring of --mc-focus-width in `focus`, --mc-focus-offset outside. Also set globally in index.css;
 * repeated here so the components carry it wherever they're used. Never removed.
 */
export const FOCUS_RING =
  "focus-visible:outline-(length:--mc-focus-width) focus-visible:outline-offset-(--mc-focus-offset) focus-visible:outline-focus focus-visible:outline-solid";

/** Unavailable: 50% opacity with aria-disabled (section 7); the control stays focusable. */
export const UNAVAILABLE = "aria-disabled:cursor-not-allowed aria-disabled:opacity-50";

/**
 * Shape, motion and the focus ring: what every base button has. Each adds its own size (TARGET or larger),
 * gap and text size, so no two classes set the same property.
 */
export const BUTTON_BASE = [
  "inline-flex items-center justify-center",
  "rounded-(--mc-radius) border-(length:--mc-border-width) border-solid",
  "font-sans leading-tight font-medium select-none",
  TRANSITION,
  PRESS,
  FOCUS_RING,
  UNAVAILABLE,
].join(" ");

/** At least --mc-size-target (40px, or 56/64px with Accessible sizes/Largest) both ways. */
export const TARGET = "min-h-(--mc-size-target) min-w-(--mc-size-target)";

/** Hover is the control's own hover fill, never on an unavailable or pressed button (the pressed fill stays). */
export const HOVER = "not-aria-disabled:not-aria-pressed:hover:bg-control-hover";

/**
 * Pressed or on (section 7): the `selected` fill, a thin `accent` outline, and accent words in a heavier weight, so it
 * never differs by color alone. The outline is the accent border plus an inset ring making up the rest of its 1.5px, so
 * the focus ring (an outline) can still show around it, and nothing moves when it's pressed.
 */
export const PRESSED =
  "aria-pressed:border-accent aria-pressed:bg-selected aria-pressed:text-accent aria-pressed:font-bold aria-pressed:shadow-[inset_0_0_0_0.5px_var(--mc-accent)]";

/** The same look for a button whose menu or panel is open. */
export const OPENED =
  "aria-expanded:border-accent aria-expanded:bg-selected aria-expanded:text-accent aria-expanded:shadow-[inset_0_0_0_0.5px_var(--mc-accent)]";

/**
 * The tray that holds the parts of one joined control: a segmented control, or a stepper (− 100% +) with quiet buttons
 * in it. Its corners nest round theirs.
 */
export const TRAY =
  "rounded-[calc(var(--mc-radius)+0.1875rem)] border border-solid border-(--mc-tray-edge,transparent) bg-surface-2 p-0.5";

/** A key's name, as in "Shift + A": on a `<kbd>`, wherever one is shown. */
export const KEY =
  "shrink-0 rounded-(--mc-radius-sm) bg-surface px-1.5 py-px font-sans text-(length:--mc-text-sm) font-normal shadow-[0_0_0_1px_var(--mc-line)]";

/** The icon beside or above a name, at --mc-size-icon. */
export const ICON = "inline-flex shrink-0 items-center justify-center [&>svg]:size-(--mc-size-icon)";

/**
 * A floating island over the board (the dock, the style bars, the zoom and undo corners): `bg`, a hairline edge, and the
 * lowest shadow. Its buttons rest on it with no fill of their own (`mc-island`, index.css), so a bar reads as one quiet
 * thing and not as a row of boxes. Solid edges instead of shadows in high contrast.
 */
export const ISLAND =
  "mc-island pointer-events-auto flex items-center gap-(--mc-size-gap) rounded-(--mc-radius-lg) border border-line bg-raised p-(--mc-inset) shadow-(--mc-shadow-sm)";

/**
 * What opens over the page: a menu, a flyout, a panel hanging from a button. Higher than an island. Give it `data-anim`
 * (motion.ts) so it arrives and leaves smoothly.
 */
export const POPUP =
  "mc-popup rounded-(--mc-radius-lg) border border-solid border-line bg-raised text-fg shadow-(--mc-shadow)";

/**
 * The card a mode works on (the graph, the figure, the tile mat), on the board's veil. It goes on a box round what is
 * drawn, not on the drawing itself, which the dark themes invert (a shadow would glow).
 */
export const MODE_CARD =
  "mc-mode-card rounded-(--mc-radius-lg) shadow-(--mc-shadow) outline-1 outline-solid outline-line";

/**
 * A short message that floats over the board: what went wrong, or what the board is doing. Its icon and words say which;
 * NOTICE_DANGER adds the color and a stronger edge. Give it `data-anim="drop"` at the top, `"rise"` at the bottom.
 */
export const NOTICE = `pointer-events-auto flex max-w-full items-center gap-2 py-(--mc-inset) ps-3.5 pe-(--mc-inset) text-(length:--mc-text-base) font-medium ${POPUP}`;
export const NOTICE_DANGER = "border-danger! text-danger!";

/** Something to type or choose in: `border` edge (3:1), and the edge becomes the focus ring (`mc-field`, index.css). */
export const FIELD =
  "mc-field rounded-(--mc-radius) border-(length:--mc-border-width) border-solid border-border bg-bg font-sans text-(length:--mc-text-base) text-fg placeholder:text-hint transition-[border-color,box-shadow,background-color] duration-(--mc-duration-fast) ease-(--mc-ease) not-aria-disabled:not-read-only:hover:border-muted";

/**
 * The math field laid over the board where math is typed (a formula, a system's rows, the calculator's line): the board's
 * own ground, and an accent line with a soft ring round it that says "typing here". No border and no wider than the
 * screen, so the math stands exactly where it will stand once it is done (`mc-inline-field`, index.css).
 */
export const INLINE_FIELD = "mc-inline-field rounded-(--mc-radius) border-0 bg-bg px-2 py-0.5 text-fg";

/**
 * A row of a list where one is chosen and shown beside it or used (the glossary's words): tinted, heavier, and with a
 * marker at its start, so it is never told by color alone. Add the height, the padding and the text size.
 */
export const CHOICE = `relative flex w-full shrink-0 cursor-pointer rounded-(--mc-radius) border-0 bg-transparent text-start font-sans text-fg hover:bg-surface-2 before:absolute before:inset-y-2 before:start-0 before:w-[3px] before:scale-y-0 before:rounded-full before:bg-accent before:transition-[scale] before:duration-(--mc-duration) before:ease-(--mc-ease) aria-selected:bg-selected aria-selected:font-semibold aria-selected:before:scale-y-100 ${TRANSITION} ${FOCUS_RING}`;

/** A search field: this on the label round it, and SEARCH_INPUT on the input, after its magnifying glass. */
export const SEARCH = `flex min-h-(--mc-size-target) shrink-0 items-center gap-2.5 ps-3 pe-2 ${FIELD}`;
export const SEARCH_INPUT =
  "-my-(--mc-border-width) min-h-(--mc-size-target) min-w-0 flex-1 border-0 bg-transparent p-0 font-sans text-(length:--mc-text-base) text-fg placeholder:text-hint";
