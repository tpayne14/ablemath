import { afterEach, describe, expect, it, vi } from "vitest";
import type { MeBody } from "../../../shared/auth";
import { parseMe, parseStudents, parseWaiting, parseWaitingAnswer } from "../../../shared/replies";
import { classesImIn, studentOnly } from "./account";
import { actingStudent, STUDENT_HEADER } from "./acting";
import { api } from "./endpoints";
import { rememberedMe, rememberMe } from "./boards/identity";
import { parsePath, pathOf } from "./router";
import { browserFetch } from "./sync/transport";
import { liveUrl } from "./sync/live";

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });

/** The headers each request went with, by its path. */
function watchRequests() {
  const sent = new Map<string, Record<string, string>>();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      sent.set(url.split("?")[0]!, (init?.headers ?? {}) as Record<string, string>);
      return json({ status: "ok" });
    }),
  );
  return sent;
}

const at = (path: string) => window.history.replaceState(null, "", path);

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  at("/");
});

describe("a class one is in as a student", () => {
  it("is named by the address alone", () => {
    expect(actingStudent("/class/as/stu-1")).toBe("stu-1");
    expect(actingStudent("/class/as/stu-1/work/w1")).toBe("stu-1");
    for (const path of ["/class", "/join", "/class/as", "/class/demo/as/stu-1", "/class/assignments"])
      expect(actingStudent(path), path).toBeNull();
    expect(parsePath("/class/as/stu-1")).toEqual({ name: "join" });
    expect(parsePath("/class/as/stu-1/work/w1")).toEqual({ name: "student-work", workId: "w1" });
    expect(parsePath("/class/as/stu-1/people").name).toBe("not-found");
    expect(parsePath("/class/demo/as/demo-me").name).toBe("not-in-demo");
    at("/class/as/stu-1");
    expect(pathOf({ name: "join" })).toBe("/class/as/stu-1");
    expect(pathOf({ name: "student-work", workId: "w1" })).toBe("/class/as/stu-1/work/w1");
    expect(pathOf({ name: "classes" })).toBe("/class");
    at("/join");
    expect(pathOf({ name: "student-work", workId: "w1" })).toBe("/join/work/w1");
  });

  it("puts the student on the student's requests and sockets, and never on the account's own", async () => {
    const sent = watchRequests();
    at("/class/as/stu-1");
    await api.confirmNotice();
    await api.signOut();
    await api.stopWaiting();
    await api.deleteAccount();
    await browserFetch("/api/work/w1/updates?as=stu-1", { method: "GET" });
    expect(sent.get("/api/student/notice")).toMatchObject({ [STUDENT_HEADER]: "stu-1" });
    expect(sent.get("/api/work/w1/updates")).toEqual({ [STUDENT_HEADER]: "stu-1" });
    for (const path of ["/api/auth/sign-out", "/api/join/cancel", "/api/me"])
      expect(sent.get(path), path).not.toHaveProperty(STUDENT_HEADER);
    expect(liveUrl({ path: "work/w1", as: "stu-1" }, "https://site.test")).toBe(
      "wss://site.test/api/work/w1/live?as=stu-1&student=stu-1",
    );
    at("/class");
    await api.signOut();
    expect(sent.get("/api/auth/sign-out")).not.toHaveProperty(STUDENT_HEADER);
    expect(liveUrl({ path: "boards/b1", as: "u1" }, "https://site.test")).toBe(
      "wss://site.test/api/boards/b1/live?as=u1",
    );
  });
});

const me = (more: Partial<MeBody>): MeBody => ({
  user: { id: "u1", name: "Maya Rivera", email: "maya@example.test", owner: false },
  organizations: [],
  ...more,
});
const studentIn = [
  {
    studentId: "stu-1",
    organization: { id: "o1", name: "Rio Vista" },
    classes: [
      { id: "c1", name: "Algebra 1" },
      { id: "c2", name: "Homeroom" },
    ],
  },
  { studentId: "stu-2", organization: { id: "o2", name: "Summer School" }, classes: [{ id: "c3", name: "Geometry" }] },
];

describe("the two lists", () => {
  it("lists each class one is in, with its school and the student one is there", () => {
    expect(classesImIn(me({ studentIn }))).toEqual([
      { id: "c1", name: "Algebra 1", studentId: "stu-1", school: "Rio Vista" },
      { id: "c2", name: "Homeroom", studentId: "stu-1", school: "Rio Vista" },
      { id: "c3", name: "Geometry", studentId: "stu-2", school: "Summer School" },
    ]);
    expect(classesImIn(me({}))).toEqual([]);
  });

  it("tells an account that only studies from a teacher's", () => {
    expect(studentOnly(me({ studentIn }))).toBe(true);
    expect(studentOnly(me({}))).toBe(true);
    const school = { id: "o1", name: "Rio Vista", kind: "school" as const, admin: false };
    expect(studentOnly(me({ organizations: [school], studentIn }))).toBe(false);
    expect(studentOnly(me({ user: { ...me({}).user, owner: true } }))).toBe(false);
  });

  it("never keeps a student's id on the device", () => {
    rememberMe(me({ studentIn }));
    expect(rememberedMe()).toBeNull();
    const school = { id: "o1", name: "Rio Vista", kind: "school" as const, admin: false };
    rememberMe(me({ organizations: [school], studentIn }));
    expect(rememberedMe()?.organizations).toHaveLength(1);
    expect(JSON.stringify(localStorage)).not.toContain("stu-1");
  });

  it("reads what the server says of accounts", () => {
    expect(parseMe(me({ studentIn })).studentIn).toEqual(studentIn);
    const listed = { id: "s1", name: "Maya R.", version: 1, email: "maya@example.test", signsIn: null };
    expect(parseStudents({ students: [listed] }).students).toEqual([listed]);
    const asking = { id: "r1", name: "Maya R.", studentId: null, askedAt: 1, email: "maya@example.test" };
    expect(parseWaiting({ waiting: [asking] }).waiting).toEqual([asking]);
    expect(parseWaitingAnswer({ status: "admitted", studentId: "s1" })).toEqual({
      status: "admitted",
      studentId: "s1",
    });
    expect(() => parseStudents({ students: [{ ...listed, signsIn: "other" }] })).toThrow();
  });
});
