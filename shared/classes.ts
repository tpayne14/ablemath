/** Classes and people, as they cross the network. */
import { ApiFormatError, record, textField } from "./api";
import { checkName, ROSTER_MAX } from "./roster";

/** The wording an individual teacher confirms about their school's approval. Change it when the words change. */
export const APPROVAL_VERSION = "2026-12-draft-1";

/**
 * The statement a test site asks for instead: "I will use only made-up students here". Recorded under a name of its
 * own, so it can never count as a school's approval.
 */
export const TEST_SITE_APPROVAL_VERSION = "test-site-made-up-1";

/** The statement in force: a test site asks for its own, everywhere else asks about the school's approval. */
export const approvalVersion = (testSite: boolean) => (testSite ? TEST_SITE_APPROVAL_VERSION : APPROVAL_VERSION);

export interface ClassBody {
  id: string;
  organizationId: string;
  name: string;
  status: "active" | "ended";
  startsOn: string | null;
  endsOn: string | null;
  /** When the class and everything in it is deleted. */
  deleteOn: string;
  /** The asker's role; null for a case manager or an admin. */
  role: "teacher" | "co-teacher" | null;
  /** Sent when `role` is null: how they reach it. */
  as?: "case-manager" | "admin";
  version: number;
}

export interface StudentBody {
  id: string;
  name: string;
  version: number;
  /** For staff of the class only: the school email they sign in with, or that a teacher added. */
  email?: string | null;
  /** For staff of the class only: "google" once an account is linked. */
  signsIn?: "google" | null;
}

export interface StaffBody {
  userId: string;
  name: string;
  email: string;
  role: "teacher" | "co-teacher";
}

/** A class in an admin's list of classes: who teaches it. */
export interface SchoolClassBody {
  id: string;
  /** Its school (a district's list covers several). */
  organizationId: string;
  name: string;
  /** Ended, or past its last day. */
  ended: boolean;
  staff: StaffBody[];
}

export function parseStaffAssignment(value: unknown): { userId: string; role: "teacher" | "co-teacher" } {
  const body = record(value);
  if (body.role !== "teacher" && body.role !== "co-teacher")
    throw new ApiFormatError("role should be teacher or co-teacher.");
  return { userId: id(body.userId, "userId"), role: body.role };
}

function id(value: unknown, what: string): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(value))
    throw new ApiFormatError(`${what} is not an id.`);
  return value;
}

function name(value: unknown): string {
  const checked = typeof value === "string" ? checkName(value) : null;
  if (!checked || "problem" in checked) throw new ApiFormatError("name is not a name.");
  return checked.name;
}

/** A calendar date, or null. */
function day(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const real =
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    new Date(`${value}T00:00:00Z`).toJSON()?.startsWith(value);
  if (!real) throw new ApiFormatError("should be a date (YYYY-MM-DD).");
  return value as string;
}

export function parseVersion(value: unknown): number {
  const version = record(value).version;
  if (!Number.isSafeInteger(version) || (version as number) < 1) throw new ApiFormatError("version is missing.");
  return version as number;
}

export interface ClassDetails {
  name: string;
  startsOn: string | null;
  endsOn: string | null;
}

export function parseClassDetails(value: unknown): ClassDetails {
  const body = record(value);
  const details = { name: textField(body, "name", 200), startsOn: day(body.startsOn), endsOn: day(body.endsOn) };
  if (details.startsOn && details.endsOn && details.startsOn > details.endsOn)
    throw new ApiFormatError("endsOn is before startsOn.");
  return details;
}

/**
 * `organizationId` null or left out: in a space of one's own. `confirmAdult`: "I'm a teacher or tutor, 18 or older",
 * needed to start the free trial.
 */
export function parseNewClass(value: unknown): ClassDetails & { organizationId: string | null; confirmAdult: boolean } {
  const body = record(value);
  return {
    organizationId: body.organizationId == null ? null : id(body.organizationId, "organizationId"),
    confirmAdult: body.confirmAdult === true,
    ...parseClassDetails(value),
  };
}

/** The school a class moves into. */
export function parseClassMove(value: unknown): { organizationId: string } {
  return { organizationId: id(record(value).organizationId, "organizationId") };
}

export function parseApproval(value: unknown): { version: string } {
  return { version: textField(record(value), "version", 40) };
}

function list(value: unknown): unknown[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > ROSTER_MAX)
    throw new ApiFormatError(`should be a list of 1 to ${ROSTER_MAX}.`);
  return value;
}

/** A school email, lowercase. */
function address(value: unknown): string {
  const email = typeof value === "string" && value.length <= 320 ? value.trim().toLowerCase() : "";
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email)) throw new ApiFormatError("email is not an address.");
  return email;
}

/** Each is a new student's name, or an existing student to add to this class too, with a school email if wanted. */
export type StudentToAdd = ({ name: string } | { studentId: string }) & { email?: string };

export function parseStudentsToAdd(value: unknown): StudentToAdd[] {
  const students = list(record(value).students).map((entry): StudentToAdd => {
    const item = record(entry);
    const email = item.email === undefined ? {} : { email: address(item.email) };
    return item.studentId === undefined
      ? { name: name(item.name), ...email }
      : { studentId: id(item.studentId, "studentId"), ...email };
  });
  const emails = students.flatMap((s) => (s.email === undefined ? [] : [s.email]));
  if (new Set(emails).size !== emails.length) throw new ApiFormatError("an email is given twice.");
  return students;
}

export function parseNames(value: unknown): string[] {
  return list(record(value).names).map(name);
}

export function parseStudentRename(value: unknown): { name: string; version: number } {
  return { name: name(record(value).name), version: parseVersion(value) };
}

export function parseEmail(value: unknown): string {
  return textField(record(value), "email", 320).toLowerCase();
}

export function parseStaff(value: unknown): { email: string; role: "co-teacher" } {
  const role = record(value).role;
  if (role !== "co-teacher") throw new ApiFormatError("role should be co-teacher.");
  return { email: parseEmail(value), role };
}
