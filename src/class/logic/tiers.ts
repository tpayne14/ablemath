/** What a signed-in account's tier means for what is offered. Logic only; the server decides. */
import type { MeBody } from "../../../shared/auth";
import { todayFor } from "./permissions";

/** The days the running trial still has, counting today, or null. */
export function trialDaysLeft(me: MeBody, now = Date.now()): number | null {
  const until = me.trial?.until;
  if (!until) return null;
  const days = Math.round((Date.parse(until) - Date.parse(todayFor(now))) / 86_400_000) + 1;
  return Math.max(0, days);
}

/** The last day of an ended license or trial of one's own space, or null when nothing of it has ended. */
export function ownAccessEnded(me: MeBody): string | null {
  const own = me.organizations.find((o) => o.kind === "individual" && o.admin);
  return own?.license && !own.license.live ? own.license.until : null;
}

/** An adult by their own word with no school or space: a free account, who may start to teach. */
export const mayStartTeaching = (me: MeBody) => me.user.age13 === true && !me.organizations.length;

/** Making a class there would start the free trial, which takes "I'm a teacher or tutor, 18 or older". */
export function startsTrial(me: MeBody, organizationId: string): boolean {
  if (me.trial?.used) return false;
  const place = me.organizations.find((o) => o.id === organizationId);
  if (!place) return organizationId === "";
  return place.kind === "individual" && !place.license?.live && !place.license?.until;
}

/** Whether a space is one's own, where there are no co-teachers or case managers. */
export const isOwnSpace = (me: MeBody, organizationId: string) =>
  me.organizations.find((o) => o.id === organizationId)?.kind === "individual";

/** The schools a class of one's own may move into: ones one belongs to, with a live license. */
export const schoolsToMoveTo = (me: MeBody) =>
  me.organizations.filter((o) => o.kind === "school" && o.license?.live === true);

/** The schools and districts one is an admin of. */
export const administered = (me: MeBody) => me.organizations.filter((o) => o.admin && o.kind !== "individual");

/** Belonging to a school or district: one may be a case manager there. */
export const inSchool = (me: MeBody) => me.organizations.some((o) => o.kind !== "individual");
