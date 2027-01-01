import { describe, expect, it } from "vitest";
import { checkLink, effectiveLinks, linkKey, wireName } from "./connections";
import { applyCommand } from "./commands";
import { createEquation, createGraph, createGraphFunction, createTable } from "./factories";
import { createWorkspaceStore } from "./store";
import { createActions } from "./actions";
import { effectiveTable, tablesLinkedTo } from "./tablePoints";
import { equationsLinkedTo } from "./linkedFunctions";
import { validateDocument } from "./validate";
import { fromYDoc, toYDoc } from "./ydoc";
import type { Link, WorkspaceDocument } from "./types";

const at = { x: 0, y: 0 };
const eq = createEquation({ id: "e", latex: "y=2x", position: at });
const g1 = createGraph({ id: "g1", position: at });
const g2 = { ...createGraph({ id: "g2", position: at }), functions: [createGraphFunction("y=3x", 0, "f")] };
const table = createTable({
  id: "t",
  position: at,
  cells: [
    ["x", "y"],
    ["2", ""],
  ],
});
const board = (...objects: WorkspaceDocument["objects"][string][]): WorkspaceDocument => ({
  schemaVersion: 1,
  objects: Object.fromEntries(objects.map((o) => [o.id, o])),
  order: objects.map((o) => o.id),
});

const keys = (doc: WorkspaceDocument) => effectiveLinks(doc).map(linkKey).sort();
const toG1: Link = { from: { object: "e" }, to: { object: "g1" } };
const toG2: Link = { from: { object: "e" }, to: { object: "g2" } };
const toTable: Link = { from: { object: "e" }, to: { object: "t", column: 1 } };

const setup = (doc: WorkspaceDocument) => {
  const store = createWorkspaceStore(doc);
  return { store, actions: createActions(store), now: () => store.getState().doc };
};

describe("one object wired to several others", () => {
  it("wires a function to two graphs and a table at once, and each follows it", () => {
    const { actions, now } = setup(board(eq, g1, g2, table));
    for (const link of [toG1, toG2, toTable]) expect(actions.connect(link).ok).toBe(true);
    expect(keys(now())).toEqual(["e>g1", "e>g2", "e>t#1"]);
    expect(equationsLinkedTo(now(), "g1")).toHaveLength(1);
    expect(equationsLinkedTo(now(), "g2")).toHaveLength(1);
    expect(effectiveTable(now(), table).cells[1]![1]).toBe("4");
    actions.update("e", { latex: "y=5x" });
    expect(effectiveTable(now(), now().objects.t as typeof table).cells[1]![1]).toBe("10");
    expect(wireName(now(), toG1)).toBe("Wire from y equals 5 x to Graph");
  });

  it("plots one table column on two graphs", () => {
    const { actions, now } = setup(board(g1, g2, table));
    actions.connect({ from: { object: "t", column: 1 }, to: { object: "g1" } });
    actions.connect({ from: { object: "t", column: 1 }, to: { object: "g2" } });
    expect(tablesLinkedTo(now(), "g1")).toHaveLength(1);
    expect(tablesLinkedTo(now(), "g2")).toHaveLength(1);
  });

  it("never wires the same pair twice, and fills a column from one function only", () => {
    const { actions, now } = setup(board(eq, g2, table));
    actions.connect(toTable);
    expect(actions.connect(toTable).message).toContain("Already connected");
    expect(keys(now())).toEqual(["e>t#1"]);
    actions.connect({ from: { object: "g2", function: "f" }, to: { object: "t", column: 1 } });
    expect(keys(now())).toEqual(["g2/f>t#1"]);
  });

  it("refuses a column filled from something that isn't y = f(x), but keeps a saved wire while it is typed", () => {
    const circle = createEquation({ id: "c", latex: "x^2+y^2=4", position: at });
    expect(checkLink(board(circle, table), { from: { object: "c" }, to: { object: "t", column: 1 } }).ok).toBe(false);
    const saved = { ...board(circle, table), links: { "c>t#1": { from: { object: "c" }, to: toTable.to } } };
    expect(Object.keys(validateDocument(saved).links ?? {})).toEqual(["c>t#1"]);
  });

  it("disconnects one wire and leaves the others, and undo brings it back", () => {
    const { actions, store, now } = setup(board(eq, g1, g2, table));
    for (const link of [toG1, toG2, toTable]) actions.connect(link);
    expect(actions.disconnect(toG1)).toBe(true);
    expect(keys(now())).toEqual(["e>g2", "e>t#1"]);
    store.getState().undo();
    expect(keys(now())).toEqual(["e>g1", "e>g2", "e>t#1"]);
  });
});

describe("boards saved with one wire in a field of the object", () => {
  const old = () =>
    board(
      { ...eq, graphLink: "g1" },
      g1,
      g2,
      { ...table, graphLink: "g1", fillY: true as const },
      {
        ...createGraph({ id: "unused", position: at }),
      },
    );
  const oldWithFunction = () => ({
    ...old(),
    objects: { ...old().objects, g1: { ...g1, functions: [createGraphFunction("y=x", 0, "a")] } },
  });

  it("open as before, from a file and from Yjs, with their one wire", () => {
    const doc = oldWithFunction();
    for (const read of [validateDocument(JSON.parse(JSON.stringify(doc))), fromYDoc(toYDoc(doc))]) {
      expect(read.links).toBeUndefined();
      expect(keys(read)).toEqual(["e>g1", "g1/a>t#1", "t#1>g1"]);
    }
  });

  it("migrate the one wire into the list when a second is made, keeping the first", () => {
    const { actions, store, now } = setup(oldWithFunction());
    actions.connect(toG2);
    expect(keys(now())).toEqual(["e>g1", "e>g2", "g1/a>t#1", "t#1>g1"]);
    expect(Object.keys(now().links!).sort()).toEqual(["e>g1", "e>g2"]);
    // The same through a file and through Yjs.
    expect(keys(fromYDoc(toYDoc(now())))).toEqual(keys(now()));
    expect(keys(validateDocument(JSON.parse(JSON.stringify(now()))))).toEqual(keys(now()));
    store.getState().undo();
    expect(now().links).toBeUndefined();
    expect(keys(now())).toEqual(["e>g1", "g1/a>t#1", "t#1>g1"]);
  });

  it("take one old wire away without bringing it back or losing the others", () => {
    const { actions, store, now } = setup(oldWithFunction());
    const fill: Link = { from: { object: "g1", function: "a" }, to: { object: "t", column: 1 } };
    const plot: Link = { from: { object: "t", column: 1 }, to: { object: "g1" } };
    actions.disconnect(fill);
    expect(keys(now())).toEqual(["e>g1", "t#1>g1"]);
    store.getState().undo();
    actions.disconnect(plot);
    expect(keys(now())).toEqual(["e>g1", "g1/a>t#1"]);
    store.getState().undo();
    actions.disconnect(toG1);
    expect(keys(now())).toEqual(["g1/a>t#1", "t#1>g1"]);
    expect("graphLink" in now().objects.e!).toBe(false);
    store.getState().undo();
    expect((now().objects.e as { graphLink?: string }).graphLink).toBe("g1");
    expect(now().links).toBeUndefined();
  });

  it("“Link to graph” on a wired table adds a second graph", () => {
    const { actions, now } = setup(board({ ...table, graphLink: "g1" }, g1, g2));
    expect(actions.linkGraph("t", "g2")).toBe(true);
    expect(keys(now())).toEqual(["t#1>g1", "t#1>g2"]);
    expect(actions.linkGraph("t", "g2")).toBe(false);
    expect(actions.unlinkGraph("t")).toBe(true);
    expect(keys(now())).toEqual([]);
  });

  it("“New graph” for a table that plots already adds a second graph", () => {
    const { actions, now } = setup(board({ ...table, graphLink: "g1" }, g1));
    const made = actions.linkToNewGraph("t")!;
    expect(keys(now())).toEqual(["t#1>g1", `t#1>${made.id}`].sort());
  });

  it("applies the connect command exactly, so its inverse restores the board", () => {
    const doc = board(eq, g1);
    const made = applyCommand(doc, { type: "connect", link: toG1 });
    expect(applyCommand(made.doc, made.inverse).doc).toEqual(doc);
  });
});
