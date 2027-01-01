import { useEffect, type RefObject } from "react";
import { create } from "zustand";
import type { CanvasController } from "../canvas";
import type { DocObject } from "../doc/types";
import type { Workspace } from "../doc/workspace";
import { BAR_MARGIN, GAP_ABOVE } from "./shell/contextBarPlacement";
import { visibleBoardArea } from "./visibleBoard";

interface Request {
  readonly objects: readonly DocObject[];
  /** They are selected, so their bar and buttons need room too. */
  readonly selected: boolean;
}
const useRequest = create<{ request: Request | null }>(() => ({ request: null }));

/** What stands over a selected object on a phone, where its bar goes above it: the turning handle, Details and the bar. */
const ROOM_FOR_BAR = GAP_ABOVE + 52 + BAR_MARGIN;

/**
 * Shows something big that has just been put on the board (a template, a worksheet's page, a card on a phone): whole, in
 * the middle of the part of the board that can be seen.
 */
export const showWhole = (objects: readonly DocObject[], { selected = false } = {}): void =>
  useRequest.setState({ request: { objects, selected } });

/** The app's side of it: once what was added is on the board, and its page is the one being looked at. */
export function useShowWhole(canvas: RefObject<CanvasController | null>): void {
  const request = useRequest((s) => s.request);
  useEffect(() => {
    if (!request) return;
    const frame = requestAnimationFrame(() => {
      const seen = visibleBoardArea();
      const bar = request.selected && window.matchMedia("(width < 48rem)").matches ? ROOM_FOR_BAR : 0;
      if (seen) canvas.current?.showInMiddle(request.objects, { ...seen, top: seen.top + bar });
      useRequest.setState({ request: null });
    });
    return () => cancelAnimationFrame(frame);
  }, [request, canvas]);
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
