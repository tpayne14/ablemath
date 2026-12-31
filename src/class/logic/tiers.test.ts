import { describe, expect, it } from "vitest";
import type { MeBody } from "../../../shared/auth";
import { birthYears, surely13 } from "./age";
import { destinations, folderOfBoard, fullName, pathTo } from "./folders";
import { placesForClasses } from "./newClass";
import {
  administered,
  inSchool,
  isOwnSpace,
  mayStartTeaching,
  ownAccessEnded,
  schoolsToMoveTo,
  startsTrial,
  trialDaysLeft,
} from "./tiers";

const NOW = Date.UTC(2027, 2, 15, 20);

const me = (more: Partial<MeBody> = {}): MeBody => ({
  user: { id: "u", name: "Made-up", email: "u@example.test", owner: false, age13: true },
  organizations: [],
  ...more,
});
const org = (
  id: string,
  kind: "school" | "individual" | "district",
  live: boolean,
  until: string | null = null,
  admin = false,
) => ({ id, name: id, kind, admin, license: { live, until } });

describe("the birth-year question", () => {
  it("offers the years with none refused, and counts a possible 12 as under 13", () => {
    const years = birthYears(new Date(NOW));
    expect(years[0]).toBe(2027);
    expect(years.at(-1)).toBe(1927);
    expect(surely13(2013, new Date(NOW))).toBe(true);
    expect(surely13(2014, new Date(NOW))).toBe(false);
    expect(surely13(2020, new Date(NOW))).toBe(false);
  });
});

describe("tiers", () => {
  it("counts the trial's days, today among them", () => {
    expect(trialDaysLeft(me({ trial: { used: true, until: "2027-03-15" } }), NOW)).toBe(1);
    expect(trialDaysLeft(me({ trial: { used: true, until: "2027-04-13" } }), NOW)).toBe(30);
    expect(trialDaysLeft(me({ trial: { used: true } }), NOW)).toBeNull();
    expect(trialDaysLeft(me(), NOW)).toBeNull();
  });

  it("tells when one's own access ended, never a school's", () => {
    expect(ownAccessEnded(me({ organizations: [org("mine", "individual", false, "2027-01-02", true)] }))).toBe(
      "2027-01-02",
    );
    expect(ownAccessEnded(me({ organizations: [org("mine", "individual", false, null, true)] }))).toBeNull();
    expect(ownAccessEnded(me({ organizations: [org("s", "school", false, "2027-01-02")] }))).toBeNull();
    expect(ownAccessEnded(me({ organizations: [org("mine", "individual", true, "2027-09-02", true)] }))).toBeNull();
  });

  it("asks for the adult statement only where a trial would start", () => {
    expect(mayStartTeaching(me())).toBe(true);
    expect(mayStartTeaching(me({ user: { ...me().user, age13: false } }))).toBe(false);
    expect(startsTrial(me(), "")).toBe(true);
    expect(startsTrial(me({ trial: { used: true } }), "")).toBe(false);
    const own = me({ organizations: [org("mine", "individual", false, null, true), org("s", "school", true)] });
    expect(startsTrial(own, "mine")).toBe(true);
    expect(startsTrial(own, "s")).toBe(false);
    expect(startsTrial(me({ organizations: [org("mine", "individual", true, "2027-09-02", true)] }), "mine")).toBe(
      false,
    );
  });

  it("knows one's own spaces, schools and what one administers", () => {
    const all = me({
      organizations: [
        org("mine", "individual", true, null, true),
        org("s", "school", true),
        org("closed", "school", false),
        org("d", "district", true, null, true),
      ],
    });
    expect(isOwnSpace(all, "mine")).toBe(true);
    expect(isOwnSpace(all, "s")).toBe(false);
    expect(schoolsToMoveTo(all).map((o) => o.id)).toEqual(["s"]);
    expect(administered(all).map((o) => o.id)).toEqual(["d"]);
    expect(inSchool(all)).toBe(true);
    expect(inSchool(me({ organizations: [org("mine", "individual", true, null, true)] }))).toBe(false);
    // A district has no classes of its own.
    expect(placesForClasses(all).map((o) => o.id)).toEqual(["mine", "s", "closed"]);
  });
});

describe("folders", () => {
  const folders = [
    { id: "a", organizationId: "o", parentId: null, name: "Algebra", version: 1 },
    { id: "b", organizationId: "o", parentId: "a", name: "Unit 1", version: 1 },
    { id: "c", organizationId: "o", parentId: null, name: "Geometry", version: 1 },
    { id: "x", organizationId: "other", parentId: null, name: "Elsewhere", version: 1 },
  ];

  it("names the path to one", () => {
    expect(pathTo(folders, "b").map((f) => f.id)).toEqual(["a", "b"]);
    expect(fullName(folders, "b")).toBe("Algebra / Unit 1");
    expect(pathTo(folders, "gone")).toEqual([]);
    expect(folderOfBoard(folders, "b")).toBe("b");
    expect(folderOfBoard(folders, "gone")).toBeNull();
    expect(folderOfBoard(folders, undefined)).toBeNull();
  });

  it("never offers a folder itself or anything inside it, or another space's", () => {
    expect(destinations(folders, "o", "a").map((f) => f.id)).toEqual(["c"]);
    expect(destinations(folders, "o", null).map((f) => f.name)).toEqual(["Algebra", "Algebra / Unit 1", "Geometry"]);
  });
});
