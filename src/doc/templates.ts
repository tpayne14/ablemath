import { createFrame, createGeometry, createGraph, createShape, createText } from "./factories";
import type { DocObject, Point, Size } from "./types";

/**
 * Templates (roadmap 2.13, Track D step D3): a coordinate plane, graph paper, a number line, a Frayer model and
 * Cornell notes, each made from objects the board already draws and each on the locked background. No new
 * renderer. Every part has a name that says what it is, so it is read aloud by name and structure ("Frayer model:
 * definition, characteristics, examples, non-examples"), and every part is told by its words and its place, never
 * by color alone.
 */

export const TEMPLATE_IDS = ["coordinatePlane", "graphPaper", "numberLine", "frayer", "cornell"] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

export interface TemplateInfo {
  readonly id: TemplateId;
  /** What it is called: on its button, and for the voice ("graph paper"). */
  readonly name: string;
  /** What is said of its structure, in words. */
  readonly structure: string;
  /** Other ways to say it. */
  readonly aliases: readonly string[];
}

export const TEMPLATES: readonly TemplateInfo[] = [
  {
    id: "coordinatePlane",
    name: "Coordinate plane",
    structure: "x and y axes with a grid",
    aliases: ["coordinate plane", "coordinate grid", "x y plane"],
  },
  { id: "graphPaper", name: "Graph paper", structure: "a square grid", aliases: ["graph paper", "grid paper"] },
  { id: "numberLine", name: "Number line", structure: "a line with numbers", aliases: ["number line"] },
  {
    id: "frayer",
    name: "Frayer model",
    structure: "definition, characteristics, examples, non-examples",
    aliases: ["frayer model", "frayer", "frayer diagram"],
  },
  {
    id: "cornell",
    name: "Cornell notes",
    structure: "cue column, notes, summary",
    aliases: ["cornell notes", "cornell", "cornell note taking"],
  },
];

export function templateInfo(id: TemplateId): TemplateInfo {
  return TEMPLATES.find((t) => t.id === id)!;
}

/** The template a spoken or typed name means ("the frayer model", "graph paper"), or null. */
export function templateNamed(said: string): TemplateId | null {
  const words = said
    .toLowerCase()
    .replace(/[^a-z ]/g, " ")
    .replace(/\b(a|an|the|template|of|some)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return TEMPLATES.find((t) => t.aliases.includes(words))?.id ?? null;
}

/** The template's lines are dark gray (a named palette color, 3:1 on white), so the student's black work stands out over them. */
const quiet = { stroke: "#868e96", strokeWidth: 1 } as const;

function heading(text: string, at: Point, name: string, frameId: string): DocObject {
  return { ...createText({ text, position: at, fontSize: 20, label: name }), frameId };
}

function box(at: Point, width: number, height: number, name: string, frameId: string): DocObject {
  return {
    ...createShape({ kind: "rectangle", position: at, size: { width, height }, label: name, style: quiet }),
    frameId,
  };
}

/** The space between a template's boxes, and round them inside its frame. */
const GAP = 12;
/** A heading stands this far inside its box. */
const INSET = { x: 12, y: 8 } as const;

/** A Frayer model: a word in the middle of four boxes. Every part is a named object inside one named frame. */
function frayer(at: Point): DocObject[] {
  const w = 300;
  const h = 200;
  const word = { width: 180, height: 80 };
  const size = { width: 2 * w + 3 * GAP, height: 2 * h + 3 * GAP };
  const name = "Frayer model: definition, characteristics, examples, non-examples";
  const frame = createFrame({ position: at, size, label: name });
  const part = (col: number, row: number, title: string): DocObject[] => {
    const corner = { x: at.x + GAP + col * (w + GAP), y: at.y + GAP + row * (h + GAP) };
    // The lower headings start below the word in the middle, which would cover the one beside it.
    const down = row ? word.height / 2 : 0;
    return [
      box(corner, w, h, `Frayer model, ${title.toLowerCase()} box`, frame.id),
      heading(
        title,
        { x: corner.x + INSET.x, y: corner.y + INSET.y + down },
        `Frayer model, ${title.toLowerCase()} heading`,
        frame.id,
      ),
    ];
  };
  const center: DocObject = {
    ...createShape({
      kind: "ellipse",
      position: { x: at.x + (size.width - word.width) / 2, y: at.y + (size.height - word.height) / 2 },
      size: word,
      label: "Frayer model, the word in the middle",
      text: "Word",
      // White, named so, so the lines of the boxes do not run through the word.
      style: { ...quiet, fill: "#ffffff" },
    }),
    frameId: frame.id,
  };
  return [
    frame,
    ...part(0, 0, "Definition"),
    ...part(1, 0, "Characteristics"),
    ...part(0, 1, "Examples"),
    ...part(1, 1, "Non-examples"),
    center,
  ];
}

/** Cornell notes: a narrow cue column beside the notes, and a summary row under both. */
function cornell(at: Point): DocObject[] {
  const cue = 180;
  const notes = 440;
  const body = 520;
  const summary = 160;
  const name = "Cornell notes: cue column, notes, summary";
  const size = { width: cue + notes + 3 * GAP, height: body + summary + 3 * GAP };
  const frame = createFrame({ position: at, size, label: name });
  const part = (corner: Point, width: number, height: number, title: string, what: string): DocObject[] => [
    box(corner, width, height, `Cornell notes, ${what}`, frame.id),
    heading(
      title,
      { x: corner.x + INSET.x, y: corner.y + INSET.y },
      title === "Notes" ? "Cornell notes, notes heading" : `Cornell notes, ${what.replace(" row", "")} heading`,
      frame.id,
    ),
  ];
  const left = at.x + GAP;
  const top = at.y + GAP;
  return [
    frame,
    ...part({ x: left, y: top }, cue, body, "Cues", "cue column"),
    ...part({ x: left + cue + GAP, y: top }, notes, body, "Notes", "notes area"),
    ...part({ x: left, y: top + body + GAP }, size.width - 2 * GAP, summary, "Summary", "summary row"),
  ];
}

/**
 * The objects of a template with its top-left corner at `at`, each on the background. Ids are fresh each time.
 */
export function createTemplate(id: TemplateId, at: Point): DocObject[] {
  const made: DocObject[] =
    id === "coordinatePlane"
      ? [
          createGraph({
            position: at,
            size: { width: 480, height: 480 },
            display: "plane",
            label: "Coordinate plane: x and y axes with a grid",
          }),
        ]
      : id === "graphPaper"
        ? [
            {
              ...createGeometry({
                position: at,
                size: { width: 560, height: 420 },
                background: "grid",
                label: "Graph paper: a square grid",
              }),
              backgroundOnBoard: true,
            },
          ]
        : id === "numberLine"
          ? [createGraph({ position: at, display: "numberLine", label: "Number line: a line with numbers" })]
          : id === "frayer"
            ? frayer(at)
            : cornell(at);
  return made.map((o) => ({ ...o, onBackground: true }) as DocObject);
}

/** How much room a template takes, so it can be put in the middle of what is seen. */
export function templateSize(id: TemplateId): Size {
  const all = createTemplate(id, { x: 0, y: 0 });
  const far = (side: "width" | "height", from: "x" | "y") =>
    Math.max(...all.map((o) => o.position[from] + ("size" in o && o.size ? o.size[side] : 0)));
  return { width: far("width", "x"), height: far("height", "y") };
}
