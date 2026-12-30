// The access log's table is rebuilt to take new actions (migrations 0014, 0016, 0017 and 0019): every row must come through as it
// was.
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { expect, it } from "vitest";

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");
const folder = path.resolve(import.meta.dirname, "../migrations");

it("keeps every line of the access log, column for column", () => {
  const db = new DatabaseSync(":memory:");
  const files = readdirSync(folder).sort();
  const at = files.findIndex((f) => f.startsWith("0014_"));
  const apply = (file: string) => db.exec(readFileSync(path.join(folder, file), "utf8"));
  files.slice(0, at).forEach(apply);
  db.exec("INSERT INTO organizations (id, kind, name, created_at) VALUES ('oooooooooooooooooooooo', 'school', 'S', 0)");
  const add = db.prepare("INSERT INTO access_log VALUES (?, 'oooooooooooooooooooooo', ?, ?, ?, ?, ?, ?, ?)");
  add.run("a".repeat(22), "class-1", "staff", "user-1", "open_work", "student", "student-1", 1);
  add.run("b".repeat(22), null, "system", null, "delete", "class", null, 2);
  add.run("c".repeat(22), null, "staff", "user-1", "export_goals", "student", "student-1", 3);
  const read = () => db.prepare("SELECT * FROM access_log ORDER BY id").all();
  const before = read();
  files.slice(at).forEach(apply);
  // The column added since (the operator's reason) comes last, and is empty on the old lines.
  const after = read().map(({ reason, ...row }) => {
    expect(reason).toBeNull();
    return row;
  });
  expect(JSON.stringify(after)).toBe(JSON.stringify(before));
  db.close();
});

it("keeps the operator's lines and their reasons when staff changes are added", () => {
  const db = new DatabaseSync(":memory:");
  const files = readdirSync(folder).sort();
  const at = files.findIndex((f) => f.startsWith("0017_"));
  const apply = (file: string) => db.exec(readFileSync(path.join(folder, file), "utf8"));
  files.slice(0, at).forEach(apply);
  db.exec("INSERT INTO organizations (id, kind, name, created_at) VALUES ('oooooooooooooooooooooo', 'school', 'S', 0)");
  const add = db.prepare("INSERT INTO access_log VALUES (?, 'oooooooooooooooooooooo', ?, ?, ?, ?, ?, ?, ?, ?)");
  add.run("a".repeat(22), "class-1", "staff", "user-1", "open_work", "student", "student-1", 1, null);
  add.run("b".repeat(22), null, "staff", "user-1", "operator_access", "organization", "o", 2, "security");
  add.run("c".repeat(22), null, "staff", "deleted", "account_delete", "account", null, 3, null);
  const read = () => JSON.stringify(db.prepare("SELECT * FROM access_log ORDER BY id").all());
  const before = read();
  files.slice(at).forEach(apply);
  expect(read()).toBe(before);
  db.close();
});

it("keeps every line when linking students' accounts is added", () => {
  const db = new DatabaseSync(":memory:");
  const files = readdirSync(folder).sort();
  const at = files.findIndex((f) => f.startsWith("0019_"));
  const apply = (file: string) => db.exec(readFileSync(path.join(folder, file), "utf8"));
  files.slice(0, at).forEach(apply);
  db.exec("INSERT INTO organizations (id, kind, name, created_at) VALUES ('oooooooooooooooooooooo', 'school', 'S', 0)");
  const add = db.prepare("INSERT INTO access_log VALUES (?, 'oooooooooooooooooooooo', ?, ?, ?, ?, ?, ?, ?, ?)");
  add.run("a".repeat(22), "class-1", "staff", "user-1", "staff_assign", "staff", "user-2", 1, null);
  add.run("b".repeat(22), null, "staff", "user-1", "operator_access", "organization", "o", 2, "legal");
  add.run("c".repeat(22), null, "system", null, "delete", "class", null, 3, null);
  const read = () => JSON.stringify(db.prepare("SELECT * FROM access_log ORDER BY id").all());
  const before = read();
  files.slice(at).forEach(apply);
  expect(read()).toBe(before);
  db.close();
});
