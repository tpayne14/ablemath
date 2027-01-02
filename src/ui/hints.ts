import type { AppTool } from "./tools";

/**
 * The key hints (docs/design-system.md, principle 5): one quiet line at the top center saying how to use
 * the tool, mode or editor in hand. This is the one list. A new tool, mode or editor adds its hint here in
 * the same change; `hints.test.ts` fails without one. Wording uses the keys the handlers really read
 * (SvgCanvas, TextEditor, TableEditor, Placement); never put in a key that does nothing.
 */

/** One part of a hint: a key (shown as a key cap) and what it does, or words on their own. */
export interface HintPart {
  key?: string;
  text: string;
}
export type Hint = readonly HintPart[];

/** Something being edited in place, or a mode over the board. */
export const EDITORS = [
  "text",
  "note",
  "glossaryCard",
  "formula",
  "system",
  "table",
  "gridMath",
  "gridMove",
  "graph",
  "tiles",
  "xbox",
  "calculator",
  "question",
  "sticker",
] as const;
export type EditorKind = (typeof EDITORS)[number];
export const MODES = [
  "geometry",
  "graphing",
  "solving",
  "background",
  "tiles",
  "work",
  "marks",
  "replay",
  "paused",
  "shown",
  "live",
  "liveWork",
  "help",
  "goals",
  "goal",
  "report",
  "license",
  "aboutSchools",
  "demo",
  "classPanel",
  "keeping",
  "download",
  "accessLog",
  "deleteAccount",
  "licenses",
  "schoolClasses",
  "myClasses",
  "accountJoin",
  "asStudent",
  "unlink",
  "signUp",
  "plans",
  "caseload",
  "caseloadStudent",
  "admin",
  "inviteAdmin",
  "folders",
  "moveClass",
] as const;
export type ModeKind = (typeof MODES)[number];

export type HintContext =
  | { kind: "tool"; tool: AppTool }
  /** The Select tool with something selected. */
  /**
   * `wired`: the one selected object has wires. `locked`: nothing selected can be changed until it is unlocked
   * ("teacher": a student's board, and the teacher put it there, so it can't be).
   */
  | { kind: "selection"; wired?: boolean; locked?: "here" | "teacher" | undefined }
  /** A wire is chosen. */
  | { kind: "wire" }
  /** Focus is in the Board panel's list (Track Q, Q5): its keys, which the list no longer prints in its footer. */
  | { kind: "list" }
  | { kind: "editing"; editor: EditorKind }
  | { kind: "mode"; mode: ModeKind };

const words = (text: string): HintPart => ({ text });
const key = (k: string, text: string): HintPart => ({ key: k, text });

const SHAPE: Hint = [words("Drag to draw"), key("Shift", "for even sides")];
const STRAIGHT: Hint = [words("Drag to draw"), key("Shift", "level, upright or at 45°")];

export const TOOL_HINTS: Record<AppTool, Hint> = {
  select: [words("Click to select"), words("Drag to move"), key("Shift", "click to add")],
  hand: [words("Drag to move around"), words("Scroll or pinch to zoom")],
  rectangle: SHAPE,
  diamond: SHAPE,
  ellipse: SHAPE,
  arrow: STRAIGHT,
  line: STRAIGHT,
  freehand: [words("Drag to draw"), key("Ctrl+Z", "to undo")],
  highlighter: [words("Drag over anything to highlight it"), key("Ctrl+Z", "to undo")],
  text: [words("Click to type"), words("Drag for a box the text wraps in")],
  note: [words("Click for a sticky note"), words("Drag for a bigger one"), key("Enter", "puts one in the middle")],
  formula: [words("Click where the math goes, then type it")],
  graph: [words("Drag a box"), words("then type a function")],
  numberLine: [words("Drag a line"), words("then type an inequality like x > 3")],
  geometry: [words("Drag a box"), words("then add shapes in Geometry mode")],
  table: [words("Click to place a table"), words("drag wide for variables across, tall for down")],
  gridMath: [
    words("Click a box to write there"),
    words("Drag a written term to move it"),
    key("Enter", "starts a block in the middle"),
  ],
  eraser: [words("Drag over a pen drawing to erase it")],
};

export const EDITOR_HINTS: Record<EditorKind, Hint> = {
  text: [key("Enter", "new line"), key("Alt+=", "a function or formula"), key("Esc", "done")],
  note: [key("Enter", "new line"), key("Esc", "done")],
  // A glossary card is not typed into: its bar changes the word, or say "change the word to slope".
  glossaryCard: [
    words("Change word in the bar picks another word"),
    key("Enter", "does the same"),
    words("or say “change the word to slope”"),
    key("Arrows", "to nudge"),
  ],
  formula: [words("Type the math"), key("Enter", "when done"), key("Alt+W", "where am I")],
  system: [words("Type each function"), key("Enter", "next function, then done"), key("Esc", "done")],
  table: [key("Tab", "next cell"), key("Enter", "next row"), key("Ctrl+Enter", "insert row"), key("Esc", "done")],
  graph: [words("Type a function"), words("a letter such as m gets a slider"), key("Enter", "when done")],
  gridMath: [
    words("One term to a box"),
    key("Space", "next box"),
    key("Enter", "new row"),
    words("Arrows and Tab move between boxes"),
    key("Alt+M", "move this term"),
    key("Esc", "done"),
    words("or say “new line”, “swap 2x and 7”"),
  ],
  // A term picked up (Move term, Alt+M, or "pick up"): where it goes is chosen, then put down.
  gridMove: [
    words("Arrows or Next spot and Previous spot choose where it goes"),
    key("Enter", "puts it down"),
    key("Esc", "puts it back"),
    words("or say “place it”"),
  ],
  xbox: [
    words("Fill in the four boxes in Details"),
    words("or say “x box product 6”"),
    words("Hint says what to do next"),
    key("Arrows", "to nudge"),
  ],
  calculator: [
    key("Enter", "to type a sum, and again to calculate"),
    key("↑ ↓", "earlier sums"),
    key("Esc", "to finish"),
    words("or say “calculate 3 times 4”"),
    key("Arrows", "to nudge"),
  ],
  // Algebra tiles are placed on a mat, in the tile mode: not typed into.
  tiles: [key("Enter", "to move the tiles by hand"), words("or say “add two x tiles”"), key("Arrows", "to nudge")],
  // A question box chosen: what fills it is gone into with Enter.
  question: [key("Enter", "into the question"), key("Esc", "back to the board")],
  // A sticker chosen: its words are fixed, so it is only moved or deleted.
  sticker: [words("Drag to move"), key("Arrows", "to nudge"), key("Del", "to delete")],
};

/** The modes' own lines (Geometry and Interactive graphing replace these with what the tool in hand does). */
const MODE_HINTS: Record<ModeKind, Hint> = {
  geometry: [words("Drag a shape from the sidebar"), key("Esc", "back")],
  graphing: [words("Drag a piece from the sidebar onto the graph"), key("Esc", "back")],
  solving: [words("Write the next line"), key("Tab", "other side"), key("Enter", "check"), key("Esc", "stop")],
  tiles: [
    words("Drag tiles from the tray or around the mat"),
    key("R", "turn"),
    key("F", "flip"),
    key("Delete", "take away"),
    key("Esc", "back"),
  ],
  // A student's class work (Q3d): the questions are reached in order with Tab.
  work: [key("Tab", "from question to question")],
  // A teacher over a student's work (Phase 3, Q4b).
  // Replay of a student's work (Q4c): the controls are at the bottom; the slider has its own keys.
  replay: [words("Play or step through"), key("Arrows", "move the slider")],
  // A live lesson, on a student's page.
  paused: [words("Paused by your teacher"), words("Read aloud and settings still work")],
  shown: [words("Your teacher's screen: look, or listen to it"), words("Back to my work leaves it")],
  marks: [words("Draw or add a note to mark"), words("their work underneath can't be changed")],
  // The class's live screens: the wall of boards, and one opened to help.
  live: [key("Tab", "from board to board"), key("Enter", "opens one"), words("Stuck students come first")],
  liveWork: [key("Tab", "to Show help"), key("Enter", "shows or hides your help on the class's screens")],
  help: [words("Draw or type to help"), words("they see it as you write")],
  // A class's goals, one goal and the report builder.
  goals: [key("Tab", "from goal to goal"), key("Enter", "opens one")],
  goal: [key("Tab", "through the goal"), words("Data points are added at the bottom")],
  report: [key("Tab", "through the choices"), key("Space", "ticks a box"), words("The preview is at the bottom")],
  // Without a license (the page the Class button opens), the demo class, and the class panel over a board.
  license: [key("Tab", "to Try the demo class"), key("Enter", "opens it")],
  aboutSchools: [key("Tab", "to Print"), key("Enter", "prints or saves it")],
  demo: [key("Tab", "through the demo"), key("Enter", "opens")],
  classPanel: [key("Tab", "through the class panel"), key("Esc", "closes it")],
  // Keeping, deleting and licenses: read-only classes, the year-end warning, the download, the log and accounts.
  keeping: [key("Tab", "to Download the class"), key("Enter", "starts it")],
  download: [key("Tab", "to Cancel or Close"), key("Esc", "cancels")],
  accessLog: [key("Tab", "to the filter"), words("Older lines are under Load more")],
  deleteAccount: [words("Type DELETE, then press Delete my account"), key("Tab", "moves on")],
  licenses: [words("Type to find a school"), key("Enter", "opens a button")],
  schoolClasses: [key("Tab", "to a class's buttons"), key("Enter", "opens one")],
  // A school account: the two lists of classes, asking to join as yourself, a class you're in, and unlinking one.
  myClasses: [key("Tab", "from class to class"), key("Enter", "opens one")],
  accountJoin: [words("Type your class code"), key("Enter", "asks to join")],
  asStudent: [key("Tab", "to your work"), key("Enter", "opens it")],
  unlink: [key("Tab", "to Keep or Unlink"), key("Esc", "cancels")],
  // Account tiers: the year of birth before a free account, the plans, caseloads, the admin pages, folders, and moving
  // a class into a school.
  signUp: [key("↑ ↓", "choose a year"), key("Tab", "to Continue")],
  plans: [key("Tab", "from plan to plan"), key("Enter", "opens a button")],
  caseload: [key("Tab", "from student to student"), key("Enter", "opens one")],
  caseloadStudent: [key("Tab", "through their classes"), key("Enter", "opens one")],
  admin: [key("Tab", "through the lists"), key("Enter", "opens one")],
  inviteAdmin: [key("Enter", "invites"), key("Esc", "cancels")],
  folders: [key("Enter", "opens a folder"), words("Options has Move and Rename")],
  moveClass: [key("Tab", "to Move"), key("Enter", "asks before moving")],
  // A teacher has unlocked the page's background (Track D, step D2): it is selected and changed like anything else.
  background: [words("Select and change the background like anything else")],
};

/** Added to Geometry's and Interactive graphing's line while a tool's flyout of options shows by the dock. */
const FLYOUT_HINT: Hint = [key("↑", "for its options"), key("Esc", "closes them")];
/** A Mac or an iPhone or iPad keyboard: ⌘ where others have Ctrl. */
export const ON_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** The same with the tools in a column at the side, where the options open to its right. */
const SIDE_FLYOUT_HINT: Hint = [key("→", "for its options"), key("Esc", "closes them")];
export const flyoutHint = (side: boolean): Hint => (side ? SIDE_FLYOUT_HINT : FLYOUT_HINT);

const SELECTION: Hint = [key("Enter", "to edit"), key("Del", "to delete"), key("Arrows", "to nudge, Shift for more")];

/** An object with wires: how to step to them from it. */
const WIRED_SELECTION: Hint = [SELECTION[0]!, key("W", "its wires"), ...SELECTION.slice(1)];

/** Locked: the keys that change it would only say so. */
const LOCKED: Hint = [words("Locked, so it stays as it is"), key("Ctrl+Shift+L", "to unlock")];
const TEACHERS: Hint = [words("Your teacher put this here, so it stays as it is")];

/** A wire chosen (Disconnect is in the bar over it). */
const WIRE: Hint = [
  words("Disconnect is in the bar"),
  key("Delete", "disconnects"),
  key("W", "next wire"),
  key("Esc", "back"),
];

const LIST: Hint = [
  key("Arrows", "move"),
  key("Enter", "edit"),
  key("F2", "rename"),
  key("Del", "delete"),
  key("Alt + arrows", "move on the board"),
];

/** The hint for what the student is doing, or null where there's nothing to say. */
export function hintFor(context: HintContext): Hint | null {
  switch (context.kind) {
    case "tool":
      return TOOL_HINTS[context.tool];
    case "selection":
      if (context.locked) return context.locked === "teacher" ? TEACHERS : LOCKED;
      return context.wired ? WIRED_SELECTION : SELECTION;
    case "wire":
      return WIRE;
    case "list":
      return LIST;
    case "editing":
      return EDITOR_HINTS[context.editor];
    case "mode":
      return MODE_HINTS[context.mode];
  }
}

/** While dwell is on (Settings → Drawing → Dwell to click): shown with, or instead of, the hint for what is in hand. */
export const DWELL_HINT: Hint = [words("Rest on a button to press it")];

/**
 * While switch scanning is on, from the keys it really reads: "Switch scanning · Space to move · Enter to choose" (one
 * switch: only the key that chooses). `keyName` turns " " into "Space". `alt`: in a box where the plain keys type, they
 * are held with Alt.
 */
export function scanningHint(mode: "one" | "two", next: string, select: string, alt = false): Hint {
  const held = alt ? (ON_MAC ? "⌥ " : "Alt ") : "";
  const name = (k: string) =>
    held + (k === " " ? "Space" : k.length === 1 ? k.toUpperCase() : k.replace(/^Arrow/, "Arrow "));
  return mode === "two"
    ? [words("Switch scanning"), key(name(next), "to move"), key(name(select), "to choose")]
    : [words("Switch scanning"), key(name(select), "to choose")];
}

/** The hint as one sentence, for tests and tooltips: "Enter to edit · Del to delete". */
export function hintText(hint: Hint): string {
  return hint.map((p) => (p.key ? `${p.key} ${p.text}` : p.text)).join(" · ");
}

/**
 * The same hints for a device with only touch (a phone or tablet): no keys, "Tap" for "Click", and where the
 * keys were the point (Enter to edit), what touch does instead. Parts that are only a key and its action
 * (Shift for even sides, Esc to stop) go.
 */
const TOUCH_OVERRIDES: Partial<Record<string, Hint>> = {
  "mode:license": [words("Tap Try the demo class to look around")],
  "mode:aboutSchools": [words("Tap Print or save as PDF to keep a copy")],
  "mode:demo": [words("Tap to look around the demo")],
  "mode:classPanel": [words("Tap the X to close the class panel")],
  "mode:keeping": [words("Tap Download the class to keep a copy")],
  "mode:download": [words("Tap Cancel to stop")],
  "mode:accessLog": [words("Tap Load more for older lines")],
  "mode:deleteAccount": [words("Type DELETE, then tap Delete my account")],
  "mode:licenses": [words("Type to find a school, then tap a button")],
  "mode:schoolClasses": [words("Tap Add a teacher under a class")],
  "mode:myClasses": [words("Tap a class to open it")],
  "mode:accountJoin": [words("Type your class code, then tap Ask to join")],
  "mode:asStudent": [words("Tap a piece of work to open it")],
  "mode:unlink": [words("Tap Unlink, or keep it")],
  "mode:signUp": [words("Choose your year, then tap Continue")],
  "mode:plans": [words("Tap a button under a plan")],
  "mode:caseload": [words("Tap a student to open them")],
  "mode:caseloadStudent": [words("Tap Work or Goals to open them")],
  "mode:admin": [words("Tap a school, a class or a student")],
  "mode:inviteAdmin": [words("Type an email address, then tap Invite")],
  "mode:folders": [words("Tap a folder to open it"), words("Options has Move and Rename")],
  "mode:moveClass": [words("Tap Move, and you are asked first")],
  selection: [words("Tap to select"), words("Drag to move"), words("Tap again for more")],
  list: [words("Tap a row to select it"), words("tap it again for its details")],
  "editing:text": [words("Type"), words("tap outside when finished")],
  "editing:note": [words("Type"), words("tap outside when finished")],
  "editing:formula": [words("Type the math"), words("tap Done when finished")],
  "editing:system": [words("Type each function"), words("tap Add function for more"), words("tap Done when finished")],
  "editing:table": [words("Tap a cell to type"), words("tap outside when finished")],
  "editing:gridMath": [words("Tap a box to write there"), words("tap outside when finished")],
  "editing:question": [words("Tap a choice or a box in the question"), words("Open larger makes it easier to read")],
  "editing:sticker": [words("Drag to move"), words("Tap again for more")],
  "editing:gridMove": [words("Next spot and Previous spot choose where it goes"), words("Place here puts it down")],
  "editing:graph": [words("Type a function"), words("tap outside when finished")],
  "mode:solving": [words("Write the next line"), words("Check to try it")],
  "mode:background": [words("Tap to select and change the background")],
  "mode:geometry": [words("Drag a shape from the dock below"), words("tap Done when finished")],
  "mode:graphing": [words("Drag a piece from the dock below onto the graph"), words("tap Done when finished")],
  "mode:replay": [words("Tap Play, or step through")],
  "mode:live": [words("Tap a board to open it"), words("Stuck students come first")],
  "mode:liveWork": [words("Tap Show help to let the class see your help on this work")],
  "mode:goals": [words("Tap Open to see a goal")],
  "mode:goal": [words("Data points are added at the bottom")],
  "mode:report": [words("Tap a box to include it"), words("The preview is at the bottom")],
  "mode:work": [words("Tap a question to answer it")],
  "mode:tiles": [words("Drag a tile from the tray onto the mat"), words("tap Done when finished")],
  "tool:select": [words("Tap to select"), words("Drag to move")],
  "tool:hand": [words("Drag to move around"), words("Pinch to zoom")],
};

function touchWords(hint: Hint): Hint | null {
  const parts = hint
    .filter((p) => !p.key)
    .map((p) => ({ text: p.text.replace(/^Click\b/, "Tap").replace(/^Scroll or pinch/, "Pinch") }));
  return parts.length ? parts : null;
}

/** The line the shell shows: the three most useful things. A way out (Esc) that comes later takes the third place. */
export function shortHint(hint: Hint): Hint {
  const out = hint.slice(3).find((p) => p.key === "Esc");
  return out ? [...hint.slice(0, 2), out] : hint.slice(0, 3);
}

/** `hintFor`, for a device with only touch: see TOUCH_OVERRIDES. */
export function touchHintFor(context: HintContext): Hint | null {
  if (context.kind === "selection" && context.locked) return touchWords(hintFor(context)!);
  const id =
    context.kind === "selection" || context.kind === "list" || context.kind === "wire"
      ? context.kind
      : `${context.kind}:${contextName(context)}`;
  return TOUCH_OVERRIDES[id] ?? (hintFor(context) ? touchWords(hintFor(context)!) : null);
}

function contextName(context: HintContext): string {
  switch (context.kind) {
    case "tool":
      return context.tool;
    case "editing":
      return context.editor;
    case "mode":
      return context.mode;
    case "selection":
    case "list":
    case "wire":
      return "";
  }
}
