import { FOCUS_RING, POPUP, TRANSITION, UNAVAILABLE } from "./styles";

/**
 * Every menu's look: a panel on `bg` with a hairline edge, --mc-radius-lg and --mc-shadow; rows --mc-size-target tall with
 * corners that nest inside the panel's; a quiet icon, the words, the key at the end in `muted`; groups split by a
 * hairline; deleting last, in `danger`. Give the panel `data-anim="pop"`, so it grows out of what opened it.
 */
export const MENU_PANEL = [
  // Never taller than the screen: at large text sizes the rows scroll inside the panel, and every one stays
  // reachable by mouse, touch, keyboard (focus scrolls to it) and switch (the owner, 17 December 2026, T4).
  "flex max-h-[calc(100dvh-1rem)] w-max min-w-58 flex-col gap-(--mc-size-gap) overflow-y-auto overscroll-contain p-(--mc-inset)",
  POPUP,
  FOCUS_RING,
].join(" ");

export const MENU_ITEM = [
  "group/item flex w-full shrink-0 items-center gap-3 px-2.5 text-start",
  "min-h-(--mc-size-target) rounded-(--mc-radius) border-0 bg-transparent font-sans leading-tight text-(length:--mc-text-base) text-fg",
  "[&_svg]:size-4.5 [&_svg]:shrink-0 [&_svg:not([data-color])]:text-muted",
  TRANSITION,
  FOCUS_RING,
  UNAVAILABLE,
  "not-aria-disabled:hover:bg-surface-2 focus-visible:bg-surface-2",
].join(" ");

/** A hairline between groups. */
export const MENU_SEPARATOR = "mx-2.5 my-1 h-px shrink-0 bg-line";

/** The key at the end of a row (not on a phone, which has none and needs the room). */
export const MENU_KEY = "ms-auto ps-6 max-md:hidden text-(length:--mc-text-sm) text-muted";

/** A small title at the top, saying what the menu is for ("Graph", "Board"). */
export const MENU_TITLE = "px-2.5 pt-2 pb-1 text-(length:--mc-text-sm) leading-tight text-muted";

/** A deleting row: `danger` words and icon, and a pale tint of it under the pointer. */
export const MENU_DANGER =
  "text-danger! [&_svg]:text-danger! not-aria-disabled:hover:bg-danger-bg! focus-visible:bg-danger-bg!";

/** Deleting, in `danger`: the words say it too, so not color alone. */
export const dangerous = (label: string) => /^(delete|remove|clear)\b/i.test(label);
