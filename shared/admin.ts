/** What admins see of their school or district, as it crosses the network (server/src/routes/admin.ts). */
import type { LicenseState } from "./license";

export interface AdminOrganizationsBody {
  organizations: {
    id: string;
    name: string;
    kind: "school" | "district";
    districtId: string | null;
    license: LicenseState;
  }[];
}

export interface AdminStudentBody {
  id: string;
  name: string;
  organizationId: string;
  classes: { id: string; name: string }[];
}

export interface AdminStudentsBody {
  students: AdminStudentBody[];
  /** Ask for more with `?after=` this; null at the end. */
  next: string | null;
}

export interface AdminTeacherBody {
  userId: string;
  name: string;
  email: string;
  memberOf: { organizationId: string; admin: boolean }[];
  classes: { id: string; name: string; role: "teacher" | "co-teacher"; organizationId: string }[];
}

export interface AdminTeachersBody {
  teachers: AdminTeacherBody[];
}

export interface AdminLogBody {
  /** Newest first. */
  lines: {
    id: string;
    at: number;
    organizationId: string;
    /** The admin's name; null once their account is deleted. */
    admin: string | null;
    /** `organization`: a list of it was read. */
    target: { kind: "class" | "student" | "teacher" | "organization"; id: string; name: string | null };
    classId: string | null;
    className: string | null;
  }[];
  next: string | null;
}
