import { describe, expect, it } from "vitest";
import { parseErrorBody } from "./api";
import {
  parseAdminLog,
  parseAdminOrganizations,
  parseAdminStudents,
  parseAdminTeachers,
  parseCaseload,
  parseCaseloadSearch,
  parseClass,
  parseFolders,
  parseMe,
} from "./replies";

const one = { id: "a", name: "Made-up" };

describe("the answers of the account tiers", () => {
  it("reads caseloads and the student search", () => {
    const caseload = {
      students: [{ ...one, organizationId: "o", classes: [one] }],
      requests: [{ id: "r", studentId: "s", name: "Bo K.", askedAt: 1 }],
      toAnswer: [
        {
          id: "r",
          studentId: "s",
          studentName: "Bo K.",
          userId: "u",
          userName: "N",
          userEmail: "n@x.test",
          askedAt: 2,
        },
      ],
    };
    expect(parseCaseload(caseload)).toEqual(caseload);
    expect(() => parseCaseload({ ...caseload, students: [one] })).toThrow();
    const found = { students: [{ ...one, organizationId: "o", school: "S" }] };
    expect(parseCaseloadSearch(found)).toEqual(found);
  });

  it("reads folders", () => {
    const folders = { folders: [{ id: "f", organizationId: "o", parentId: null, name: "Unit", version: 1 }] };
    expect(parseFolders(folders)).toEqual(folders);
    expect(() => parseFolders({ folders: [{ id: "f" }] })).toThrow();
  });

  it("reads what admins see", () => {
    const organizations = {
      organizations: [{ ...one, kind: "district", districtId: null, license: { live: true, until: "2027-06-01" } }],
    };
    expect(parseAdminOrganizations(organizations)).toEqual(organizations);
    expect(() => parseAdminOrganizations({ organizations: [{ ...one, kind: "individual" }] })).toThrow();
    const students = { students: [{ ...one, organizationId: "o", classes: [one] }], next: "500" };
    expect(parseAdminStudents(students)).toEqual(students);
    const teachers = {
      teachers: [
        {
          userId: "u",
          name: "T",
          email: "t@x.test",
          memberOf: [{ organizationId: "o", admin: false }],
          classes: [{ ...one, role: "co-teacher", organizationId: "o" }],
        },
      ],
    };
    expect(parseAdminTeachers(teachers)).toEqual(teachers);
    const log = {
      lines: [
        {
          id: "l",
          at: 3,
          organizationId: "o",
          admin: null,
          target: { kind: "organization", id: "o", name: "S" },
          classId: null,
          className: null,
        },
      ],
      next: null,
    };
    expect(parseAdminLog(log)).toEqual(log);
  });

  it("keeps how someone reaches a class, the trial, age and a refusal's reason", () => {
    const cls = {
      id: "c",
      organizationId: "o",
      name: "A",
      status: "active",
      startsOn: null,
      endsOn: null,
      deleteOn: "2027-08-31",
      role: null,
      as: "admin",
      version: 1,
    };
    expect(parseClass(cls).as).toBe("admin");
    const me = parseMe({
      user: { id: "u", name: "N", email: "n@x.test", owner: false, age13: true },
      trial: { used: true, until: "2027-01-30" },
      organizations: [{ ...one, kind: "district", admin: true }],
    });
    expect(me.user.age13).toBe(true);
    expect(me.trial).toEqual({ used: true, until: "2027-01-30" });
    expect(parseErrorBody({ error: { code: "forbidden" }, reason: "needs-school-license" }).reason).toBe(
      "needs-school-license",
    );
  });
});
