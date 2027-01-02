import type { PixelRect } from "../canvas";
import { useBigKeyboard } from "./math/bigKeyboard";

/**
 * The part of the board a person can actually see right now, in client pixels: the board's box, less the top bar,
 * the List and Details drawers when they are open over its right edge, the dock along its bottom, and the math
 * keyboard (MathLive's or the big-key one) when it is up. Context bars float and move out of the way of what they
 * are for, so they are not taken off. Used by `CanvasController.bringIntoView`, the one way a feature moves the view
 * to show something (owner list 17 December 2026, T11).
 */
export function visibleBoardArea(): PixelRect | null {
  const board = document.getElementById("canvas-region")?.getBoundingClientRect();
  if (!board || !board.width || !board.height) return null;
  let { left, top, right, bottom } = board;
  const GAP = 8;
  for (const bar of document.querySelectorAll<HTMLElement>('[data-canvas-bar="top"]')) {
    const box = bar.getBoundingClientRect();
    if (box.height > 0 && box.bottom > top && box.top < top + board.height / 2) top = Math.max(top, box.bottom + GAP);
  }
  for (const drawer of document.querySelectorAll<HTMLElement>("aside#board-panel")) {
    const box = drawer.getBoundingClientRect();
    if (box.width > 0 && box.left < right && box.right > left) right = Math.max(left, box.left);
  }
  // The controls along the bottom, each a pressable island: the dock in the middle takes room off the bottom, and the
  // zoom bar and the undo bar at the left and right edges take it off that side (so the area does not depend on
  // where the thing to be shown is, and the view cannot go back and forth).
  const third = board.width / 3;
  const foot = screenFoot();
  for (const box of bottomControls()) {
    // One that a math keyboard lies over is put away meanwhile: it takes no room.
    if (box.top <= top || box.bottom > foot + GAP) continue;
    if (box.right <= board.left + third) left = Math.max(left, box.right + GAP);
    else if (box.left >= board.right - third) right = Math.min(right, box.left - GAP);
    else bottom = Math.min(bottom, box.top - GAP);
  }
  return { left, top, right, bottom: Math.max(top, Math.min(bottom, foot)) };
}

/** The lowest a thing can reach on screen and be seen: above the math keyboard (either one) and the device's own. */
export function screenFoot(): number {
  const GAP = 8;
  const big = useBigKeyboard.getState().height;
  const mathlive = window.mathVirtualKeyboard?.visible ? Math.round(window.mathVirtualKeyboard.boundingRect.height) : 0;
  const foot = window.innerHeight - Math.max(big, mathlive) - GAP;
  const viewport = window.visualViewport;
  return viewport && viewport.scale <= 1.01 ? Math.min(foot, viewport.offsetTop + viewport.height - GAP) : foot;
}

/** The board's left and right edges on screen, less the List and Details panel when it is open beside the board. */
export function boardSides(): { left: number; right: number } {
  const board = document.getElementById("canvas-region")?.getBoundingClientRect();
  const left = board?.width ? board.left : 0;
  let right = board?.width ? board.right : window.innerWidth;
  for (const drawer of document.querySelectorAll<HTMLElement>("aside#board-panel")) {
    const box = drawer.getBoundingClientRect();
    // Over the whole board (a phone) it takes nothing off: what is typed in is not behind it, it is gone.
    if (box.width > 0 && box.left > left && box.left < right && box.right >= right) right = box.left;
  }
  return { left, right };
}

/** Where each pressable island along the bottom is: the dock, a tool's bar above it, the zoom and undo corners. */
function bottomControls(): DOMRect[] {
  const boxes: DOMRect[] = [];
  for (const bar of document.querySelectorAll<HTMLElement>("[data-canvas-bar=bottom]"))
    for (const control of bar.querySelectorAll<HTMLElement>("*")) {
      if (getComputedStyle(control).pointerEvents !== "auto") continue;
      // Only the island itself, not each button in it.
      if (
        control.parentElement &&
        control.parentElement !== bar &&
        getComputedStyle(control.parentElement).pointerEvents === "auto"
      )
        continue;
      const box = control.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) boxes.push(box);
    }
  return boxes;
}

/**
 * The area to show a typed field and its menu in when no math keyboard is up: only what would really cover it takes
 * room (a bar along the bottom that lies across it), and the view only ever moves up or down for it, never sideways.
 */
export function areaForField(field: PixelRect): PixelRect | null {
  const board = document.getElementById("canvas-region")?.getBoundingClientRect();
  const seen = visibleBoardArea();
  if (!board || !seen) return null;
  const GAP = 8;
  let bottom = board.bottom;
  for (const box of bottomControls())
    if (box.left < field.right && box.right > field.left && box.top > seen.top)
      bottom = Math.min(bottom, box.top - GAP);
  bottom = Math.min(bottom, screenFoot());
  // Wider than the field on both sides by more than the margin bringIntoView keeps: no sideways move.
  const SPARE = 32;
  // No room between the top row and the bars along the bottom (the largest buttons on a phone): it goes just under the
  // top row, and what is left of it lies over the bars below, which are of no use while typing.
  const needed = field.bottom - field.top + 2 * SPARE;
  if (bottom - seen.top < needed) bottom = Math.max(bottom, Math.min(screenFoot(), seen.top + needed));
  return {
    left: field.left - SPARE,
    right: field.right + SPARE,
    // Never a move downwards for a field that is already near the top of the board.
    top: Math.min(seen.top, field.top - SPARE),
    bottom: Math.max(seen.top, bottom),
  };
}
