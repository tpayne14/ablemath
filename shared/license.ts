/** Licenses, and what the server says about keeping and deleting, as they cross the network. */
import { ApiFormatError, record, textField } from "./api";
import type { InvitationBody } from "./auth";

export const LICENSE_NOTE_MAX = 500;

/** Whether an organization has a live license, and its last day: the live one's, or when the last one ended. */
export interface LicenseState {
  live: boolean;
  /** 'YYYY-MM-DD'; null if it never had one that started. */
  until: string | null;
}

/** What a license is for: a teacher's own space ("educator", "trial"), a school or a district. */
export const LICENSE_TIERS = ["educator", "school", "district", "trial"] as const;
export type LicenseTier = (typeof LICENSE_TIERS)[number];
export const LICENSE_SOURCES = ["manual", "stripe", "trial"] as const;
export type OrganizationKind = "school" | "individual" | "district";

export interface LicenseBody {
  id: string;
  tier: LicenseTier;
  source: (typeof LICENSE_SOURCES)[number];
  startsOn: string;
  endsOn: string;
  /** When the app's owner ended it early, or null. */
  endedAt: number | null;
  /** The owner's note: sent to the owner only. */
  note?: string;
}

export interface OrganizationLicensesBody extends LicenseState {
  licenses: LicenseBody[];
}

export interface LicensedOrganization extends OrganizationLicensesBody {
  id: string;
  name: string;
  kind: OrganizationKind;
  /** A school's district, if it is under one. `live` and `until` count the district's licenses; the list doesn't. */
  districtId: string | null;
  /** A school's or district's admin invitations still waiting. */
  adminInvitations: InvitationBody[];
}

/** A class of one's own that will be deleted on `deleteOn`, told from 1 August. */
export interface ComingDeletion {
  classId: string;
  name: string;
  deleteOn: string;
}

/** A school one was removed from, and one's own boards there, until the day they are deleted. */
export interface LeavingSpace {
  organizationId: string;
  name: string;
  deleteOn: string;
  boards: { id: string; name: string }[];
}

export interface NewLicense {
  /** Left out: what fits the organization's kind (a teacher's own: "educator"). */
  tier?: LicenseTier;
  startsOn: string;
  endsOn: string;
  note: string;
}

function day(value: unknown): string {
  const real =
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    new Date(`${value}T00:00:00Z`).toJSON()?.startsWith(value);
  if (!real) throw new ApiFormatError("should be a date (YYYY-MM-DD).");
  return value as string;
}

export function parseNewLicense(value: unknown): NewLicense {
  const body = record(value);
  const [startsOn, endsOn] = [day(body.startsOn), day(body.endsOn)];
  const note = body.note ?? "";
  if (typeof note !== "string" || note.length > LICENSE_NOTE_MAX) throw new ApiFormatError("note is too long.");
  if (startsOn > endsOn) throw new ApiFormatError("endsOn is before startsOn.");
  const tier = LICENSE_TIERS.find((t) => t === body.tier);
  if (body.tier !== undefined && !tier) throw new ApiFormatError("tier is not a tier.");
  return { startsOn, endsOn, note: note.trim(), ...(tier && { tier }) };
}

export function parseNewDistrict(value: unknown): { name: string } {
  return { name: textField(record(value), "name", 200) };
}

export function parseDistrictOfSchool(value: unknown): { districtId: string | null } {
  const districtId = record(value).districtId;
  if (districtId === null) return { districtId };
  if (typeof districtId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(districtId))
    throw new ApiFormatError("districtId is not an id.");
  return { districtId };
}
