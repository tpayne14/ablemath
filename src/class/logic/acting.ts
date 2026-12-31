/**
 * A signed-in account looking at a class it is in as a student (/class/as/:studentId). Which student is told by the
 * address alone: it lives in the address and this tab, and is never stored. Every request for that student carries it,
 * as a header, or as `?student=` on a socket's address, which can't carry headers (server/README.md).
 */
export const STUDENT_HEADER = "X-AbleMath-Student";

const ACTING = /^\/class\/as\/([A-Za-z0-9_-]{1,64})(?=\/|$)/;

/** The student this page is acting as, or null: a student's own sign-in, a teacher's pages, or the demo. */
export function actingStudent(pathname = here()): string | null {
  return ACTING.exec(pathname)?.[1] ?? null;
}

/** The page's path. Read this way because the server's tests, which have no page, read the sync code too. */
const here = () => (globalThis as { location?: { pathname: string } }).location?.pathname ?? "";

/** A path of the API (with or without "/api/") that is the account's own, never a student's. */
const ACCOUNT = /^(?:\/api\/)?(?:auth\/|join\/|me(?:\?|$))/;

/** What a request to `path` adds. Nothing unless acting, and nothing on the account's own requests. */
export function studentHeaders(path: string): Record<string, string> {
  const student = actingStudent();
  return student && !ACCOUNT.test(path) ? { [STUDENT_HEADER]: student } : {};
}

/** A socket's address, naming the student. */
export function withStudent(url: string): string {
  const student = actingStudent();
  return student ? `${url}${url.includes("?") ? "&" : "?"}student=${student}` : url;
}
