import { FIELD_LOOK, FIELD_SIZE } from "./fields";

/**
 * One thing to type on one line: what it is, its box, and the button that does it. The names line up from line to line,
 * and so do the buttons (a measurement's options, the sizes panel, an X-box's boxes). With too little room, large text, the button wraps.
 */
export const LINE = "flex flex-wrap items-center gap-2";
export const LINE_LABEL = "w-23 shrink-0 text-(length:--mc-text-sm) leading-tight text-muted";
export const LINE_INPUT = `${FIELD_SIZE} w-0 min-w-16 flex-1 ${FIELD_LOOK}`;
export const LINE_BUTTON = "min-w-19 px-3!";
