import { useEffect, type RefObject } from "react";
import { create } from "zustand";
import type { CanvasController } from "../canvas";
import type { DocObject } from "../doc/types";
import type { Workspace } from "../doc/workspace";
import { visibleBoardArea } from "./visibleBoard";

const useRequest = create<{ objects: readonly DocObject[] | null }>(() => ({ objects: null }));

/**
 * Shows something big that has just been put on the board (a template, a worksheet's page, a card on a phone): whole, in
 * the middle of the part of the board that can be seen.
 */
export const showWhole = (objects: readonly DocObject[]): void => useRequest.setState({ objects: [...objects] });

/** The app's side of it: once what was added is on the board, and its page is the one being looked at. */
export function useShowWhole(canvas: RefObject<CanvasController | null>): void {
  const objects = useRequest((s) => s.objects);
  useEffect(() => {
    if (!objects) return;
    const frame = requestAnimationFrame(() => {
      const area = visibleBoardArea();
      if (area) canvas.current?.showInMiddle(objects, area);
      useRequest.setState({ objects: null });
    });
    return () => cancelAnimationFrame(frame);
  }, [objects, canvas]);
}

/**
 * The workspace, with a template or a worksheet shown as it is added, whoever adds it: the + menu, the page menu, a
 * typed command or a spoken one.
 */
export function showingWhatItAdds(workspace: Workspace): Workspace {
  const { actions } = workspace;
  return {
    ...workspace,
    actions: {
      ...actions,
      addTemplate: (id, options) => {
        const made = actions.addTemplate(id, options);
        if (made) showWhole(made);
        return made;
      },
      // Its first page is the one gone to.
      addWorksheet: (sheets, options) => {
        const made = actions.addWorksheet(sheets, options);
        if (made) showWhole(made.slice(0, 1));
        return made;
      },
    },
  };
}
