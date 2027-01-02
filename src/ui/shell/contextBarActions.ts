import { questionSlot } from "../../doc/questionSlot";
import type { DocObject } from "../../doc/types";
import type { ButtonSize, SettingsValues } from "../../settings/settings";

/**
 * Which actions a context bar offers, in order: the one place that lists every bar's buttons (the contextual
 * bar floating over the selection, ContextBar.tsx, draws them). Later steps (a multi-selection's bar, resizing
 * together) add to this list and to the matching `render` table in ContextBar.tsx; nothing else decides what
 * a bar shows.
 */
export type BarAction =
  | "unlock"
  | "edit"
  | "solve"
  | "linkSystem"
  | "listen"
  | "makeSquare"
  | "editText"
  | "noteColor"
  | "changeWord"
  | "textFormat"
  | "fillBoxes"
  | "boxMenu"
  | "boxHint"
  | "factoredForm"
  | "editTable"
  | "openQuestion"
  | "editGridMath"
  | "moveGridTerm"
  | "putInBoxes"
  | "makeEquation"
  | "swapTable"
  | "describe"
  | "replace"
  | "rename"
  | "align"
  | "editShapeText"
  | "textSize"
  | "emptyFrame"
  | "readAloud"
  | "move"
  | "more"
  | "delete";

/** An object whose text can be made bigger or smaller (the text size action). */
export function hasTextSize(o: DocObject): boolean {
  return (
    o.type === "text" ||
    o.type === "note" ||
    o.type === "glossaryCard" ||
    o.type === "equation" ||
    o.type === "system" ||
    (o.type === "shape" && Boolean(o.text))
  );
}

/**
 * A selection of several objects gets the actions all of them share (the same rule as one object's: Text size
 * when every one has text, Read aloud) plus the selection's own: Align, Move and resize, More (Duplicate, Lock)
 * and Delete. The style controls (color, fill, width, bold) come first, from `commonParts` in doc/style.ts.
 * "Resize together" is added here later, with Move and resize.
 */

/** Whether nothing here can be changed until it is unlocked. */
export const isLocked = (objects: readonly DocObject[]): boolean =>
  objects.length > 0 && objects.every((o) => o.locked);

/** What the bar's owner can do (which callbacks it was given) and the settings that change what shows. */
export interface BarContext {
  readonly objects: readonly DocObject[];
  /** The Simple view: fewer actions. */
  readonly simple: boolean;
  /** A test whose teacher turned hints off: no Hint action on an X-box. */
  readonly hintsOff?: boolean;
  /** Where the teacher turned the calculator off: no "Type a sum" on one. */
  readonly calculatorOff?: boolean;
  readonly can: {
    readonly edit: boolean;
    readonly command: boolean;
    readonly describe: boolean;
    readonly replace: boolean;
    readonly rename: boolean;
    readonly fontSize: boolean;
    readonly align: boolean;
    readonly read: boolean;
  };
  /** Whether the Move and resize menu shows: see `showsMoveAndResize`. */
  readonly moveAndResize: boolean;
  /** For one graph: its plane is square already (Make square isn't offered then). */
  readonly squareGraph: boolean;
  /** For one frame: something is inside it. */
  readonly frameHasContents: boolean;
  /** What a teacher put on an assignment's board, as the student has it: no Unlock. */
  readonly teachers?: boolean;
}

/**
 * The Move and resize menu is for students who move without dragging: it shows when a motor profile, switch
 * scanning, dwell or a larger button size is on. Everyone else moves with the arrow keys, which nudge what is
 * selected.
 */
export function showsMoveAndResize(
  s: Pick<SettingsValues, "scanning" | "dwell" | "activeProfile"> & { buttonSize: ButtonSize },
): boolean {
  return (
    s.scanning !== "off" ||
    s.dwell ||
    s.buttonSize !== "compact" ||
    s.activeProfile === "ready-switch" ||
    s.activeProfile === "ready-eye-gaze"
  );
}

/**
 * The bar's groups, in their one order for every kind of object (docs/design-system.md, "The contextual bar").
 * A thin line separates each group that has something in it from the next.
 */
export const BAR_GROUPS = ["main", "content", "colors", "look", "arrange", "delete"] as const;
export type BarGroup = (typeof BAR_GROUPS)[number];

/**
 * Which group each action is in. The style controls are not actions: the colors (text or line color, fill) join
 * "colors" and the line width, bold, italic and underline join "look" (SelectionStyle).
 */
export const GROUP_OF: Record<BarAction, BarGroup> = {
  unlock: "main",
  edit: "main",
  editText: "main",
  editShapeText: "main",
  solve: "main",
  changeWord: "main",
  fillBoxes: "main",
  editTable: "main",
  openQuestion: "main",
  editGridMath: "main",
  rename: "main",
  linkSystem: "content",
  listen: "content",
  makeSquare: "content",
  boxMenu: "content",
  boxHint: "content",
  factoredForm: "content",
  moveGridTerm: "content",
  putInBoxes: "content",
  makeEquation: "content",
  swapTable: "content",
  describe: "content",
  replace: "content",
  emptyFrame: "content",
  readAloud: "content",
  noteColor: "colors",
  textFormat: "look",
  textSize: "look",
  align: "arrange",
  move: "arrange",
  more: "arrange",
  delete: "delete",
};

/**
 * The actions of the bar for these objects, in the order they are drawn: by group (BAR_GROUPS), and inside a
 * group in the order added here. */
export function barActions(ctx: BarContext): BarAction[] {
  const { objects, can } = ctx;
  if (!objects.length) return [];
  const only = objects.length === 1 ? objects[0]! : null;
  const out: BarAction[] = [];
  const add = (action: BarAction, when = true) => {
    if (when) out.push(action);
  };

  // Locked: only what leaves it as it is, and the way to unlock it. Nothing that would only answer "it's locked".
  if (isLocked(objects)) {
    add("unlock", !ctx.teachers);
    // A question box is always the teacher's, so locked for a student, and is there to be answered.
    add("openQuestion", only?.type === "question" && Boolean(questionSlot()));
    add("listen", only?.type === "graph" && can.command);
    add("readAloud", can.read);
    add("more");
    return out;
  }

  add(
    "edit",
    Boolean(
      only &&
      can.edit &&
      (only.type === "equation" ||
        only.type === "system" ||
        only.type === "graph" ||
        only.type === "geometry" ||
        only.type === "tiles" ||
        // "Type a sum", not where the teacher turned the calculator off.
        (only.type === "calculator" && !ctx.calculatorOff)),
    ),
  );
  // A system's "Add function" and "Delete function" are in its edit menu only (the owner, 17 December 2026, T44).
  add("linkSystem", only?.type === "system" && !only.locked);
  add("solve", (only?.type === "equation" || only?.type === "system") && can.command);
  add("listen", only?.type === "graph" && can.command);
  add(
    "makeSquare",
    !ctx.simple && only?.type === "graph" && only.display !== "numberLine" && can.command && !ctx.squareGraph,
  );
  add("editText", only?.type === "text" || only?.type === "note");
  // Sticky notes: their color, for one or several of them (every one selected is a note).
  add("noteColor", can.command && objects.every((o) => o.type === "note"));
  // A glossary card: change its word (the picker), and the writing's bold, italic and underline.
  add("changeWord", only?.type === "glossaryCard" && can.command);
  add("textFormat", can.command && objects.every((o) => o.type === "glossaryCard"));
  add("fillBoxes", only?.type === "xbox");
  add("boxMenu", only?.type === "xbox" && can.command);
  add("boxHint", only?.type === "xbox" && can.command && !ctx.hintsOff);
  add("factoredForm", only?.type === "xbox" && can.command);
  add("editTable", only?.type === "table");
  // What fills a question box opens from its own button: here too, for switch scanning and dwell.
  add("openQuestion", only?.type === "question" && Boolean(questionSlot()));
  add("editGridMath", only?.type === "gridMath" && !only.locked);
  add(
    "moveGridTerm",
    only?.type === "gridMath" && !only.locked && only.gridRows.some((r) => r.cells.some((c) => c.content.trim())),
  );
  add("swapTable", only?.type === "table" && can.command && !only.locked);
  add("describe", Boolean(only && (only.type === "image" || only.type === "graph") && can.describe));
  add("replace", only?.type === "image" && can.replace);
  add("rename", only?.type === "frame" && can.rename);
  add("align", objects.length > 1 && can.align);
  // A shape with words in it has the text options: edit them, and make them bigger or smaller.
  add("editShapeText", only?.type === "shape" && Boolean(only.text));
  add("textSize", can.fontSize && objects.every(hasTextSize));
  add("emptyFrame", only?.type === "frame" && ctx.frameHasContents);
  add("readAloud", can.read);
  add("move", ctx.moveAndResize);
  add("more");
  add("delete");
  // A stable sort: groups in order, and the order added here inside each.
  return out.sort((a, b) => BAR_GROUPS.indexOf(GROUP_OF[a]) - BAR_GROUPS.indexOf(GROUP_OF[b]));
}
