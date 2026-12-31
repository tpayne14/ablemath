/**
 * What to offer, from the class's role and dates. Only for showing: the server decides (server/src/access), and a
 * button shown wrongly gets a refusal, never the thing.
 */
import type { ClassBody } from "../../../shared/classes";

/** The same day the server uses (server/src/access/dates.ts): the westernmost US states'. */
export const todayFor = (now: number) => new Date(now - 10 * 60 * 60 * 1000).toISOString().slice(0, 10);

export const leads = (c: ClassBody) => c.role === "teacher" || c.role === "co-teacher";

export const isOpen = (c: ClassBody, now = Date.now()) =>
  c.status === "active" && todayFor(now) <= c.deleteOn && (c.endsOn === null || todayFor(now) <= c.endsOn);

/** Reaching the class as a case manager: its students are the ones on their caseload (server: `as`). */
export const caseManages = (c: ClassBody) => c.role === null && c.as === "case-manager";
/** Reaching it only as an admin: everything is read, nothing changed. */
export const onlyAdmin = (c: ClassBody) => c.role === null && c.as === "admin";

export const may = (c: ClassBody, now = Date.now()) => {
  const teaching = leads(c) && isOpen(c, now);
  const caseOpen = caseManages(c) && isOpen(c, now);
  return {
    /** Change the class, its students and its staff list. */
    change: teaching,
    /** Download the list, see and take away staff, delete the class: ended or not. */
    manage: leads(c),
    /** See the staff and the class's access log. */
    see: leads(c) || onlyAdmin(c),
    /** Run the live screens: watch, pause, show, ask, and write on a board to help. Not a case manager. */
    live: teaching,
    /** Type marks and comments on students' work, send it back, accept what came late. A case manager too. */
    mark: teaching || caseOpen,
    /** Change a student's supports. */
    supports: teaching || caseOpen,
    /** Make, change, end and delete a student's goals. */
    goalsChange: teaching || caseManages(c),
    /** Add, change and remove a goal's data points. */
    goalsAdd: teaching || caseManages(c),
  };
};
