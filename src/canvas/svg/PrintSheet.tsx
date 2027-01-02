/**
 * A page of the board as it will stand on paper, small: the print dialog's preview. The picture is the one the printer
 * gets (`boardPicture`, so it is light whatever the theme, and questions have their lines to write on), on a sheet laid
 * out at the paper's real size with the printed page's margins and fit (src/ui/print.ts, `@media print` in index.css),
 * then drawn smaller. What will be printed is said in words beside it.
 */
import { useEffect, useRef, useState } from "react";
import type { WorkspaceDocument } from "../../doc/types";
import { footerText, NAME_LINE, PRINT_AREA, printFit } from "../../ui/print";
import { boundsOfObjects } from "./drawing";
import { boardPicture, type BoardPicture } from "./boardPicture";
import BoardStill from "./BoardStill";

/** Letter, at 96 to the inch. */
const PAPER = { width: 816, height: 1056 };
const frame = () => new Promise<void>((done) => requestAnimationFrame(() => done()));

export default function PrintSheet({
  document: doc,
  name,
  index,
  total,
  worksheet,
  width,
}: {
  /** What is printed of the page; null when that is nothing. */
  document: WorkspaceDocument | null;
  name: string;
  index: number;
  total: number;
  worksheet: boolean;
  /** How wide the paper is drawn, in pixels. */
  width: number;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [made, setMade] = useState<{ of: WorkspaceDocument; picture: BoardPicture | null } | null>(null);
  const picture = made && made.of === doc ? made.picture : null;
  const box = doc && boundsOfObjects(doc.order.flatMap((id) => doc.objects[id] ?? []));

  // The page is drawn out of sight, and its picture taken once it is there.
  useEffect(() => {
    if (!doc) return;
    let wanted = true;
    void (async () => {
      const find = <T extends Element>(what: string) => stage.current?.querySelector<T>(what) ?? null;
      while (wanted && !find(".mc-board-svg .mc-objects")) await frame();
      await document.fonts?.ready;
      await frame();
      const board = find<HTMLElement>(".mc-board");
      const svg = find<SVGSVGElement>(".mc-board-svg");
      if (!wanted || !board || !svg) return;
      const objects = doc.order.flatMap((id) => doc.objects[id] ?? []);
      const taken = await boardPicture(objects, svg, board, { printQuestions: true });
      if (wanted) setMade({ of: doc, picture: taken });
    })();
    return () => {
      wanted = false;
    };
  }, [doc]);

  const fit = picture && printFit(picture.width, picture.height, PRINT_AREA);
  return (
    <div
      aria-hidden="true"
      data-testid="print-sheet"
      className="relative overflow-hidden rounded-[2px] bg-white text-black shadow-(--mc-shadow) outline-1 outline-solid outline-line"
      style={{ width, height: (width * PAPER.height) / PAPER.width }}
    >
      {doc && box && !picture ? (
        <div
          ref={stage}
          className="pointer-events-none absolute flex opacity-0"
          style={{ width: box.maxX - box.minX + 8, height: box.maxY - box.minY + 8 }}
        >
          <BoardStill document={doc} theme="light" />
        </div>
      ) : null}
      <div
        className="absolute start-0 top-0 box-border flex flex-col items-center gap-2 p-[45px] leading-tight"
        style={{ ...PAPER, transform: `scale(${width / PAPER.width})`, transformOrigin: "0 0" }}
      >
        {worksheet ? <p className="m-0 mb-2 self-stretch text-[16px] whitespace-pre">{NAME_LINE}</p> : null}
        {picture && fit ? (
          <img
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(picture.svg)}`}
            alt=""
            className="mc-arrive block shrink-0 [--mc-from:0_0]"
            style={{ width: fit.width, height: fit.height }}
          />
        ) : null}
        {doc ? null : <p className="m-0 text-[16px]">Nothing on this page.</p>}
        {doc && !picture ? null : <p className="m-0 text-[14px]">{footerText(name, index, total)}</p>}
      </div>
    </div>
  );
}
