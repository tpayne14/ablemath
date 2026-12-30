/** What an account is, going by what the server says of it. */
import type { MeBody } from "../../../shared/auth";

/** An account that only studies: no school or space of its own, so nothing of a teacher's is shown to it. */
export const studentOnly = (me: MeBody) => !me.organizations.length && !me.user.owner && !me.leaving?.length;

/** The classes one is in as a student, one line each, with the school. */
export const classesImIn = (me: MeBody) =>
  (me.studentIn ?? []).flatMap((entry) =>
    entry.classes.map((c) => ({ ...c, studentId: entry.studentId, school: entry.organization.name })),
  );
