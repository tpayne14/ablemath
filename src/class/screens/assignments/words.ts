/** The words about assignments. */
import type { Settings } from "../../../../shared/questions";
import type { Status } from "../../logic/sync/sync";
import type { AssignmentState } from "../../logic/assignments/open";
import type { Clash } from "../../logic/assignments/content";
import { dayOf, FAILURES } from "../words";
import { where } from "../boards/words";

/** Where the assignment's questions and settings are. */
export function questionsWhere({ outcome, notKept, saved }: AssignmentState): { words: string; warn: boolean } {
  if (notKept)
    return { words: "This device can't save the questions (it may be full). Keep this page open.", warn: true };
  if (saved.clashes.length || outcome === "clash")
    return { words: "Changed in two places. Choose which to keep.", warn: true };
  switch (outcome) {
    case "saved":
      return { words: "Questions saved online.", warn: false };
    case null:
      return { words: "Saving the questions…", warn: false };
    case "offline":
      return { words: "No internet. The questions are saved on this device, waiting to send.", warn: true };
    case "not_found":
      return { words: "This assignment isn't online any more. It's kept on this device.", warn: true };
    default:
      return { words: `The questions aren't saved online yet: ${FAILURES[outcome]}`, warn: true };
  }
}

const SAVED = "Saved online.";

/** Both the questions and the board, in one line. */
export function bothWhere(state: AssignmentState, board: Status): { words: string; warn: boolean } {
  const questions = questionsWhere(state);
  const drawing = where(board);
  // One word for both when there is nothing to tell apart.
  if (state.outcome === "saved" && !questions.warn && board.bad === 0 && drawing.words === SAVED) return drawing;
  // On its way: a word, so that nothing round it moves while it changes.
  if (
    !questions.warn &&
    !drawing.warn &&
    board.bad === 0 &&
    (state.outcome === null || board.server === "waiting" || board.server === "checking")
  )
    return { words: "Saving…", warn: false };
  return {
    words: `${questions.words} Board: ${drawing.words}`,
    warn: questions.warn || drawing.warn || board.bad > 0,
  };
}

export const SETTING_NAMES: Record<keyof Settings, string> = {
  check: "When answers are checked",
  tries: "Tries",
  points: "Points",
  partial: "Partial credit",
  due: "Due date",
  lockAfterDue: "Lock after the due date",
  changeAfterHandIn: "Changes after handing in",
  oneAtATime: "One question at a time",
  test: "Test",
};

/** A setting's value in words, where two are set side by side. */
export function settingWords(field: keyof Settings, value: unknown): string {
  if (field === "check") return value === "now" ? "Right away" : "After handing in";
  if (field === "due") return typeof value === "number" ? dayOf(value) : "None";
  if (field === "tries") return typeof value === "number" ? String(value) : "As many as they like";
  return value ? "On" : "Off";
}

export const clashName = (clash: Clash) =>
  clash.kind === "title" ? "The title" : clash.kind === "setting" ? SETTING_NAMES[clash.field] : "A question";

export const SEEN_BY_STUDENTS =
  "Students see everything on the board. Keep answers in the questions, not written on it.";
export const NUMBERS_ONLY_IN_BOXES =
  "A made-up number, like [[a]], appears only inside question boxes, not in writing on the board.";
