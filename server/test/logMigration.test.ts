// The access log's table is rebuilt to take new actions (migrations 0014, 0016, 0017, 0019 and 0020): every row must
// come through as it was. And 0020 (the account tiers) keeps every row and column of what it replaces.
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

it("keeps every row when the account tiers are added, and turns aides into co-teachers", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  const files = readdirSync(folder).sort();
  const at = files.findIndex((f) => f.startsWith("0020_"));
  const apply = (file: string) => db.exec(readFileSync(path.join(folder, file), "utf8"));
  files.slice(0, at).forEach(apply);
  const id = (letter: string) => letter.repeat(22);
  db.exec(`
    INSERT INTO organizations (id, kind, name, created_at) VALUES
      ('${id("s")}', 'school', 'A school', 1), ('${id("i")}', 'individual', 'Someone', 2);
    INSERT INTO users (id, provider, subject, email, name, created_at, last_used_at)
      VALUES ('${id("t")}', 'google', 't', 't@example.test', 'Tess', 0, 0),
             ('${id("a")}', 'google', 'a', 'a@example.test', 'Ada', 0, 0);
    INSERT INTO organization_members VALUES
      ('${id("s")}', '${id("t")}', 1, 0, NULL), ('${id("s")}', '${id("a")}', 0, 0, NULL);
    INSERT INTO licenses (id, organization_id, starts_on, ends_on, made_by, made_at, ended_at, note) VALUES
      ('${id("l")}', '${id("s")}', '2027-01-01', '2027-12-31', 'owner', 0, NULL, ''),
      ('${id("m")}', '${id("i")}', '2027-01-01', '2027-12-31', 'owner', 0, NULL, '');
    INSERT INTO classes (id, organization_id, name, created_at) VALUES ('${id("c")}', '${id("s")}', 'Algebra', 0);
    INSERT INTO class_staff VALUES
      ('${id("c")}', '${id("s")}', '${id("t")}', 'teacher', 1, NULL),
      ('${id("c")}', '${id("s")}', '${id("a")}', 'aide', 2, 3);
    INSERT INTO students (id, organization_id, display_name) VALUES ('${id("p")}', '${id("s")}', 'Sam K.');
    INSERT INTO case_links (organization_id, user_id, student_id, added_at)
      VALUES ('${id("s")}', '${id("a")}', '${id("p")}', 7);
    INSERT INTO access_log VALUES ('${id("g")}', '${id("s")}', NULL, 'staff', '${id("t")}', 'student_email',
      'student', '${id("p")}', 4, NULL);
  `);
  const read = (table: string) => JSON.stringify(db.prepare(`SELECT * FROM ${table} ORDER BY 1, 2`).all());
  const columns = (table: string) =>
    db
      .prepare(`SELECT name FROM pragma_table_info('${table}') ORDER BY cid`)
      .all()
      .map((c) => c.name);
  const kept = ["organizations", "users", "organization_members", "licenses", "classes", "access_log"];
  const before = Object.fromEntries(
    kept.map((t) => [t, { columns: columns(t), rows: db.prepare(`SELECT * FROM ${t} ORDER BY 1, 2`).all() }]),
  );
  files.slice(at).forEach(apply);

  for (const [table, was] of Object.entries(before)) {
    // The columns as they were, in their order; new ones only after them.
    expect(columns(table).slice(0, was.columns.length), table).toEqual(was.columns);
    expect(JSON.stringify(db.prepare(`SELECT ${was.columns.join(", ")} FROM ${table} ORDER BY 1, 2`).all())).toBe(
      JSON.stringify(was.rows),
    );
  }
  expect(JSON.parse(read("class_staff"))).toMatchObject([
    { user_id: id("a"), role: "co-teacher", added_at: 2, removed_at: 3 },
    { user_id: id("t"), role: "teacher" },
  ]);
  expect(JSON.parse(read("caseloads"))).toEqual([
    {
      organization_id: id("s"),
      student_id: id("p"),
      user_id: id("a"),
      approved_by: null,
      approved_at: 7,
    },
  ]);
  expect(db.prepare("SELECT tier, source FROM licenses ORDER BY id").all()).toMatchObject([
    { tier: "school", source: "manual" },
    { tier: "educator", source: "manual" },
  ]);
  expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  db.close();
});
