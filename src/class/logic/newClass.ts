/**
 * Making a class. A teacher with a space of their own confirms their school's approval first: what they typed is kept
 * while they do.
 */
import { approvalVersion, type ClassBody, type ClassDetails } from "../../../shared/classes";
import type { MeBody } from "../../../shared/auth";
import { ApiFailure, failureOf, type Failure } from "./api";
import { api } from "./endpoints";

/** `organizationId` "": in a space of one's own that isn't made yet. `confirmAdult`: the trial's statement. */
export type Draft = ClassDetails & { organizationId: string; confirmAdult?: boolean };

let kept: Draft | null = null;

/** What was being made when approval was asked for: for one organization, or whichever it was. */
export const keptDraft = (organizationId?: string) =>
  !organizationId || kept?.organizationId === organizationId ? kept : null;
export const keep = (draft: Draft | null) => void (kept = draft);

/** Where one may make a class: in any school one belongs to, and in one's own space. */
export const placesForClasses = (me: MeBody) =>
  me.organizations.filter((o) => o.kind === "school" || (o.kind === "individual" && o.admin));

export type Made =
  | { kind: "made"; value: ClassBody }
  | { kind: "needs-approval" }
  | { kind: "confirm-adult" }
  | { kind: "failed"; failure: Failure };

export async function makeClass(draft: Draft): Promise<Made> {
  try {
    const { organizationId, ...rest } = draft;
    const value = await api.createClass({ ...rest, ...(organizationId && { organizationId }) });
    keep(null);
    return { kind: "made", value };
  } catch (caught) {
    if (caught instanceof ApiFailure && caught.code === "approval_needed") {
      keep(draft);
      return { kind: "needs-approval" };
    }
    if (caught instanceof ApiFailure && caught.reason === "confirm-adult") return { kind: "confirm-adult" };
    return { kind: "failed", failure: failureOf(caught) };
  }
}

/** Records what they confirmed, by the words they were shown: their school's approval, or a test site's statement. */
export const confirmApproval = (organizationId: string, testSite: boolean) =>
  api.approve(organizationId, approvalVersion(testSite));
