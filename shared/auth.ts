/** Sign-in and invitations, as they cross the network. */
import { ApiFormatError, record, textField } from "./api";
import type { ComingDeletion, LeavingSpace, LicenseState } from "./license";

/** Where a sign-in may come back to: pages of this site, and nothing else. */
export const RETURN_PATHS = ["/", "/class", "/class/copy", "/join"] as const;

/** Added to the return path as ?sign-in=… when signing in didn't happen. */
export const SIGN_IN_REFUSALS = ["not-invited", "unverified-email", "denied", "failed"] as const;
export type SignInRefusal = (typeof SIGN_IN_REFUSALS)[number];

export const INVITATION_DAYS = 14;

export interface ProvidersBody {
  providers: { id: string; name: string }[];
  /** Present on a test site (the preview): for made-up students only. */
  testSite?: true;
}

/** A student record the account is linked to (they signed in as a student), and its open classes. */
export interface StudentInBody {
  /** Sent back as the X-AbleMath-Student header (or ?student= on a socket) to act as this student. */
  studentId: string;
  organization: { id: string; name: string };
  classes: { id: string; name: string }[];
}

export interface MeBody {
  user: { id: string; name: string; email: string; owner: boolean };
  organizations: {
    id: string;
    name: string;
    kind: "school" | "individual";
    admin: boolean;
    /** Always sent; absent only in what a device remembered before it was. */
    license?: LicenseState;
  }[];
  /** The classes one is in as a student. Always sent; absent only in what a device remembered before it was. */
  studentIn?: StudentInBody[];
  /** One's own classes (teacher or co-teacher) to be deleted this 31 August, told from 1 August. */
  deletions?: ComingDeletion[];
  /** Schools one was removed from in the last 30 days where one still has boards of one's own. */
  leaving?: LeavingSpace[];
  /**
   * This sign-in came just before the account would have been deleted for not being used, which it kept: the day it
   * would have been.
   */
  unused?: { deleteOn: string };
}

export interface InvitationBody {
  id: string;
  email: string;
  organizationId: string | null;
  admin: boolean;
  expiresAt: number;
}

export interface InvitationsBody {
  invitations: InvitationBody[];
}

export interface NewInvitation {
  email: string;
  /** Null: the person gets a space of their own (the app's owner only). */
  organizationId: string | null;
  admin: boolean;
}

export function parseNewInvitation(value: unknown): NewInvitation {
  const body = record(value);
  const email = textField(body, "email", 320).toLowerCase();
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email)) throw new ApiFormatError("email is not an address.");
  const organizationId = body.organizationId === null ? null : textField(body, "organizationId", 64);
  if (body.admin !== undefined && typeof body.admin !== "boolean")
    throw new ApiFormatError("admin should be a boolean.");
  return { email, organizationId, admin: body.admin === true };
}
