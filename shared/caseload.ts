/** Case managers' caseloads, as they cross the network (server/src/routes/caseload.ts). */
import { ApiFormatError, record } from "./api";

export interface CaseloadBody {
  /** One's own caseload, with the classes each student is in now. */
  students: { id: string; name: string; organizationId: string; classes: { id: string; name: string }[] }[];
  /** What one has asked for and nobody has answered. */
  requests: { id: string; studentId: string; name: string; askedAt: number }[];
  /** Others' requests one may approve or decline (as an admin, or a teacher of the student). */
  toAnswer: {
    id: string;
    studentId: string;
    studentName: string;
    userId: string;
    userName: string;
    userEmail: string;
    askedAt: number;
  }[];
}

/** Students of one's school or district whose name has the letters asked for. */
export interface CaseloadSearchBody {
  students: { id: string; name: string; organizationId: string; school: string }[];
}

export function parseCaseloadRequest(value: unknown): { studentId: string } {
  const studentId = record(value).studentId;
  if (typeof studentId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(studentId))
    throw new ApiFormatError("studentId is not an id.");
  return { studentId };
}
