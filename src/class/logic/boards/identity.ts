/**
 * Who was last signed in as a teacher in this browser, so their boards open without internet. It is only used when the
 * server can't be asked, and forgotten on signing out and when the server says the session is over.
 */
import type { MeBody } from "../../../../shared/auth";
import { parseMe } from "../../../../shared/replies";
import { studentOnly } from "../account";
import { TEACHER_KEY as KEY } from "../../../persistence/teacherDevice";

export function rememberMe(me: MeBody): void {
  // An account that only studies is no teacher: the board's Class button and boards offline are a teacher's.
  if (studentOnly(me)) return forgetMe();
  try {
    // Which classes are about to be deleted is asked anew each time; their names aren't kept here. Nor are the classes
    // one is in as a student: a student's id is never stored by this.
    const kept = { ...me, studentIn: undefined, deletions: undefined, leaving: undefined, unused: undefined };
    localStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    // Blocked or full: boards then need the internet to open.
  }
}

export function forgetMe(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing kept.
  }
}

export function rememberedMe(): MeBody | null {
  try {
    const found = localStorage.getItem(KEY);
    return found ? parseMe(JSON.parse(found)) : null;
  } catch {
    return null;
  }
}
