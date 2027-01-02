import { expect, it } from "vitest";
import { initials } from "./initials";

it("takes the first letters of the first and last names, whatever comes before or around them", () => {
  expect(initials("Ms. Priyanka Oyelaran-Whitfield")).toBe("PO");
  expect(initials("Maya R.")).toBe("MR");
  expect(initials("  ana ")).toBe("A");
  expect(initials("“Émile” de la Cruz")).toBe("ÉC");
  expect(initials("Dr.")).toBe("D");
  expect(initials("")).toBe("?");
});
