import { create } from "zustand";
import type { GraphFunction, GraphParameter, ObjectId } from "../doc/types";

/**
 * Which equation or graph is being edited on the board, shared between the
 * editor (drawn over the canvas) and the object itself (drawn by the canvas).
 * A graph being edited takes the pointer, so its points can be dragged, and
 * plots the functions as they're typed, before they're saved.
 */
export interface CanvasEditing {
  readonly id: ObjectId | null;
  /** A graph's functions as typed so far; null when not editing a graph. */
  readonly draft: readonly GraphFunction[] | null;
  /** Its sliders as they stand in the editor (a letter just typed has one, with the value it was given). */
  readonly parameters: readonly GraphParameter[] | null;
  /**
   * An equation's text as it is typed on the board, before it is saved: a graph linked to the equation shows
   * it as it changes (Phase 2, step G4). Null when none is being typed.
   */
  readonly equationDraft: Readonly<Record<ObjectId, string>> | null;
}

export const useCanvasEditing = create<CanvasEditing>(() => ({
  id: null,
  draft: null,
  parameters: null,
  equationDraft: null,
}));

export function startEditing(
  id: ObjectId,
  draft: readonly GraphFunction[] | null = null,
  parameters: readonly GraphParameter[] | null = null,
) {
  useCanvasEditing.setState({ id, draft, parameters, equationDraft: null });
}

export function stopEditing() {
  useCanvasEditing.setState({ id: null, draft: null, parameters: null, equationDraft: null });
}

/** The equation (or system function) `id` has this text typed in it so far (null: no longer being typed). */
export function setEquationDraft(id: ObjectId, latex: string | null) {
  useCanvasEditing.setState((s) => {
    // Several can be typed at once (a system's functions), each under its own id.
    const { [id]: _was, ...others } = s.equationDraft ?? {};
    const next = latex === null ? others : { ...others, [id]: latex };
    return { equationDraft: Object.keys(next).length ? next : null };
  });
}

/**
 * A slider on a graph that is being edited moved (its strip on the board), or a value was typed there: the editor beside
 * the graph, which holds the values until the edit is done, takes it. `widen`: a typed value past the end widens it.
 */
export interface EditedParameter {
  readonly graph: ObjectId;
  readonly name: string;
  readonly value: number;
  readonly widen: boolean;
}
const PARAMETER_EVENT = "mc-edited-parameter";
export const sendEditedParameter = (detail: EditedParameter) =>
  window.dispatchEvent(new CustomEvent(PARAMETER_EVENT, { detail }));
export function onEditedParameter(take: (moved: EditedParameter) => void): () => void {
  const on = (e: Event) => take((e as CustomEvent<EditedParameter>).detail);
  window.addEventListener(PARAMETER_EVENT, on);
  return () => window.removeEventListener(PARAMETER_EVENT, on);
}
