/** Adding students: what was typed or uploaded, which of them may be students one already teaches, what to send. */
import type { StudentToAdd } from "../../../shared/classes";
import { nameKey, parseRoster, type Roster } from "../../../shared/roster";
import { api } from "./endpoints";

export interface Candidate {
  name: string;
  /** Their school email, if one was given. */
  email?: string;
  /** The same name appears earlier in the list. */
  duplicate: boolean;
  /** Students one already teaches with this name, not in this class. Never joined without being asked. */
  matches: string[];
  /** The one chosen as being this student, or null: a new student. */
  sameAs: string | null;
}

export const readRoster = (input: string): Roster => parseRoster(input);

/** The list may be sent: some names, no line that couldn't be read, and not too many. */
export const sendable = (roster: Roster) => roster.rows.length > 0 && !roster.tooMany && roster.problems.length === 0;

export async function findCandidates(classId: string, roster: Roster): Promise<Candidate[]> {
  const { matches } = await api.matches(
    classId,
    roster.rows.map((row) => row.name),
  );
  const byName = new Map(matches.map((m) => [nameKey(m.name), m.students.map((s) => s.id)]));
  return roster.rows.map(({ name, duplicate, email }) => ({
    name,
    duplicate,
    ...(email !== undefined && { email }),
    matches: byName.get(nameKey(name)) ?? [],
    sameAs: null,
  }));
}

/** What to send. A student chosen for two lines is added once, and the other line is a new student. */
export function toAdd(candidates: readonly Candidate[]): StudentToAdd[] {
  const used = new Set<string>();
  return candidates.map((candidate) => {
    const studentId = candidate.sameAs;
    const email = candidate.email === undefined ? {} : { email: candidate.email };
    if (studentId && !used.has(studentId)) {
      used.add(studentId);
      return { studentId, ...email };
    }
    return { name: candidate.name, ...email };
  });
}

/**
 * An email that is already a student's here reuses that record, whose name may differ from what was typed: the
 * teacher is told which.
 */
export function reusedNames(
  sent: readonly Candidate[],
  added: readonly { name: string; email?: string | null }[],
): { typed: string; email: string; name: string }[] {
  const byEmail = new Map(added.flatMap((s) => (s.email ? [[s.email, s.name]] : [])));
  return sent.flatMap(({ name: typed, email, sameAs }) => {
    const name = email === undefined ? undefined : byEmail.get(email);
    return !sameAs && email !== undefined && name !== undefined && nameKey(name) !== nameKey(typed)
      ? [{ typed, email, name }]
      : [];
  });
}
