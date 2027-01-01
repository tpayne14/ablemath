/**
 * The commands that add and take away wires when one object has several. Pure.
 *
 * Boards saved before attachment points keep one wire in a field of the object (`graphLink`, `fillY`, a mat's
 * `equation`), and `effectiveLinks` reads those as wires. A field holds only one, so before a second wire is made,
 * or one is taken away, what the fields stand for is written into the board's list of links (`links`), where an
 * object may have any number. The field itself stays while its wire does, so older copies of the app still see it.
 */
import { applyCommand, type Command } from "./commands";
import { effectiveLinks, linkKey, linksOf, type WireDoc } from "./connections";
import { objectOf, type Link, type ObjectId, type WorkspaceDocument } from "./types";

/** The wires an older field stands for on these objects, written into the list (nothing when they all are). */
export function keptWires(doc: WorkspaceDocument, ids: readonly ObjectId[]): Command[] {
  const stored = new Set(linksOf(doc).map(linkKey));
  return effectiveLinks(doc)
    .filter((l) => !stored.has(linkKey(l)) && (ids.includes(l.from.object) || ids.includes(l.to.object)))
    .map((link): Command => ({ type: "connect", link }));
}

/**
 * Takes these wires away, and nothing else: one command for one undo step, or null when none of them is there.
 * An older field whose wire is taken away is cleared, so that it can't bring the wire back.
 */
export function removeWires(doc: WorkspaceDocument, links: readonly Link[]): Command | null {
  const there = new Set(effectiveLinks(doc).map(linkKey));
  const gone = links.filter((l) => there.has(linkKey(l)));
  if (!gone.length) return null;
  const ids = [...new Set(gone.flatMap((l) => [l.from.object, l.to.object]))];
  const commands: Command[] = [...keptWires(doc, ids), ...gone.map((link): Command => ({ type: "disconnect", link }))];
  const after = applyCommand(doc, { type: "batch", commands }).doc;
  const wanted = new Set([...there].filter((key) => !gone.some((l) => linkKey(l) === key)));
  // A wire that shows now and shouldn't is an older field speaking up again.
  const back = effectiveLinks(after).filter((l) => !wanted.has(linkKey(l)));
  const cleared = new Set<ObjectId>();
  for (const link of back) {
    for (const id of [link.from.object, link.to.object]) {
      const obj = objectOf(after, id);
      if (!obj || cleared.has(id)) continue;
      if (obj.type === "tiles" && obj.equation !== undefined && id === link.to.object) {
        commands.push({ type: "update", id, patch: {}, clear: ["equation"] });
      } else if (
        (obj.type === "table" || obj.type === "equation" || obj.type === "system") &&
        obj.graphLink !== undefined &&
        (obj.graphLink === link.from.object || obj.graphLink === link.to.object)
      ) {
        // A table whose rows still plot there keeps that field; only the filling from the graph goes.
        const plots = wanted.has(linkKey({ from: { object: id, column: 1 }, to: { object: obj.graphLink } }));
        commands.push(
          obj.type === "table" && plots
            ? { type: "linkGraph", source: id, graph: obj.graphLink }
            : { type: "unlinkGraph", source: id },
        );
      } else continue;
      cleared.add(id);
    }
  }
  return commands.length === 1 ? commands[0]! : { type: "batch", commands };
}

/** The wires that join this table, equation or system to a graph (to `graph` only, when given). */
export function graphWiresOf(doc: WireDoc, source: ObjectId, graph?: ObjectId): Link[] {
  return effectiveLinks(doc).filter((l) => {
    const other = l.from.object === source ? l.to.object : l.to.object === source ? l.from.object : null;
    return other !== null && objectOf(doc, other)?.type === "graph" && (graph === undefined || other === graph);
  });
}
