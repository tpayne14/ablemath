/**
 * The admin pages (docs/tiers-plan.md): a district and its schools, or one school. Teachers, classes and students are
 * listed here; each opens the screens teachers use, read-only unless the admin also teaches there. What is read is
 * written in a log only admins see.
 */
import { useState, type FormEvent } from "react";
import type { AdminLogBody, AdminOrganizationsBody, AdminStudentBody, AdminStudentsBody } from "../../../shared/admin";
import type { MeBody } from "../../../shared/auth";
import { Button } from "../../ui/base";
import { failureOf, type Failure } from "../logic/api";
import { api } from "../logic/endpoints";
import { Supports } from "./assignments/Supports";
import { Hint } from "./goals/fields";
import { useLoad } from "./hooks";
import { logTime, licenseWords } from "./keeping/words";
import { Requests } from "./Requests";
import { SchoolClasses } from "./SchoolClasses";
import { CaseManagers } from "./Students";
import { Go, LINK, LIST, NameField, Problem, ROW, Screen, STACK, WRAP } from "./ui";

const HINT = { kind: "mode", mode: "admin" } as const;

type Organization = AdminOrganizationsBody["organizations"][number];

export function Admin() {
  const { data, failure, reload } = useLoad("admin", () => api.adminOrganizations());
  const all = data?.organizations ?? [];
  const districts = all.filter((o) => o.kind === "district");
  // A school under a district one administers is listed under it.
  const nested = new Set(
    all.filter((o) => o.kind === "school" && districts.some((d) => d.id === o.districtId)).map((o) => o.id),
  );
  const link = (o: Organization) => (
    <>
      <Go to={{ name: "admin-organization", organizationId: o.id }}>{o.name}</Go>
      <span className={`text-muted ${WRAP}`}>
        {o.kind === "district" ? "District. " : "School. "}
        {licenseWords(o.license)}
      </span>
    </>
  );
  return (
    <Screen heading="Admin">
      <Hint context={HINT} />
      <Problem failure={failure} onRetry={() => void reload()} />
      <ul className={LIST} aria-label="Districts and schools">
        {all
          .filter((o) => !nested.has(o.id))
          .map((o) => (
            <li key={o.id} className="flex flex-col gap-(--mc-size-gap)">
              <div className={ROW}>{link(o)}</div>
              {o.kind === "district" ? (
                <ul className={`${LIST} ps-6`} aria-label={`Schools of ${o.name}`}>
                  {all
                    .filter((s) => s.districtId === o.id && s.kind === "school")
                    .map((s) => (
                      <li key={s.id} className={ROW}>
                        {link(s)}
                      </li>
                    ))}
                </ul>
              ) : null}
            </li>
          ))}
      </ul>
    </Screen>
  );
}

export function AdminOrganization({ me, organizationId }: { me: MeBody; organizationId: string }) {
  const organizations = useLoad(organizationId, () => api.adminOrganizations());
  const teachers = useLoad(`${organizationId}:teachers`, () => api.adminTeachers(organizationId));
  const caseload = useLoad(`${organizationId}:requests`, () => api.caseload());
  const [changes, setChanges] = useState(0);
  const organization = organizations.data?.organizations.find((o) => o.id === organizationId);
  if (!organization) {
    return (
      <Screen heading={organizations.data || organizations.failure ? "There's nothing here" : null}>
        <Problem failure={organizations.failure} onRetry={() => void organizations.reload()} />
        <Go to={{ name: "classes" }}>Go to your classes</Go>
      </Screen>
    );
  }
  const schools = organizations.data!.organizations.filter(
    (o) => o.id === organizationId || (o.kind === "school" && o.districtId === organizationId),
  );
  const schoolName = (id: string) => (schools.length > 1 ? (schools.find((o) => o.id === id)?.name ?? "") : "");
  return (
    <Screen heading={organization.name} page="Admin">
      <Hint context={HINT} />
      <Go to={{ name: "admin" }}>All your schools and districts</Go>
      <p className="m-0">{licenseWords(organization.license)}</p>
      <p className="m-0">
        <Go to={{ name: "school", organizationId }}>People and invitations</Go>
      </p>
      {organization.kind === "district" ? (
        <DistrictSchools schools={schools.filter((s) => s.id !== organizationId)} />
      ) : null}
      <Requests requests={caseload.data?.toAnswer ?? []} onAnswered={caseload.reload} />

      <section aria-labelledby="teachers-heading" className={`${STACK} items-stretch!`}>
        <h2 id="teachers-heading" className="m-0 text-(length:--mc-text-lg)">
          Teachers
        </h2>
        <Problem failure={teachers.failure} onRetry={() => void teachers.reload()} />
        <ul className={LIST} aria-labelledby="teachers-heading">
          {teachers.data?.teachers.map((t) => (
            <li key={t.userId} className="flex flex-col items-start gap-1">
              <span className={WRAP}>
                <b>{t.name}</b>
                <br />
                {t.email}
                {t.memberOf.some((m) => m.admin) ? ". Admin" : ""}
                {schools.length > 1 ? `. ${t.memberOf.map((m) => schoolName(m.organizationId)).join(", ")}` : ""}
              </span>
              {t.classes.length ? (
                <ul
                  className="m-0 flex list-none flex-wrap gap-(--mc-size-gap) p-0"
                  aria-label={`Classes of ${t.name}`}
                >
                  {t.classes.map((c) => (
                    <li key={c.id}>
                      <Go to={{ name: "students", classId: c.id }}>{c.name}</Go>
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="text-muted">No classes.</span>
              )}
            </li>
          ))}
        </ul>
      </section>

      {organization.kind === "school" ? (
        <SchoolClasses
          organizationId={organizationId}
          me={me.user.id}
          people={(teachers.data?.teachers ?? []).filter((t) =>
            t.memberOf.some((m) => m.organizationId === organizationId),
          )}
          licensed={organization.license.live}
          onChanged={() => {
            setChanges((n) => n + 1);
            void teachers.reload();
          }}
        />
      ) : (
        <DistrictClasses organizationId={organizationId} schoolName={schoolName} />
      )}

      <AdminStudents me={me} organizationId={organizationId} schoolName={schoolName} />
      <AdminLog key={changes} organizationId={organizationId} />
    </Screen>
  );
}

function DistrictSchools({ schools }: { schools: readonly Organization[] }) {
  return (
    <section aria-labelledby="schools-heading" className={`${STACK} items-stretch!`}>
      <h2 id="schools-heading" className="m-0 text-(length:--mc-text-lg)">
        Schools
      </h2>
      {schools.length ? null : <p className="m-0">No schools yet.</p>}
      <ul className={LIST} aria-labelledby="schools-heading">
        {schools.map((s) => (
          <li key={s.id} className={ROW}>
            <Go to={{ name: "admin-organization", organizationId: s.id }}>{s.name}</Go>
            <Go to={{ name: "school", organizationId: s.id }} label={`People and invitations, ${s.name}`}>
              People and invitations
            </Go>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DistrictClasses({ organizationId, schoolName }: { organizationId: string; schoolName(id: string): string }) {
  const { data, failure, reload } = useLoad(`${organizationId}:classes`, () => api.schoolClasses(organizationId));
  return (
    <section aria-labelledby="classes-heading" className={`${STACK} items-stretch!`}>
      <h2 id="classes-heading" className="m-0 text-(length:--mc-text-lg)">
        Classes
      </h2>
      <p className="m-0">To change who teaches a class, open its school.</p>
      <Problem failure={failure} onRetry={() => void reload()} />
      {data && !data.classes.length ? <p className="m-0">No classes yet.</p> : null}
      <ul className={LIST} aria-labelledby="classes-heading">
        {data?.classes.map((c) => (
          <li key={c.id} className={ROW}>
            <Go to={{ name: "students", classId: c.id }}>{c.name}</Go>
            <span className={`text-muted ${WRAP}`}>
              {[schoolName(c.organizationId), c.staff.map((s) => s.name).join(", "), c.ended ? "Ended" : ""]
                .filter(Boolean)
                .join(". ")}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AdminStudents({
  me,
  organizationId,
  schoolName,
}: {
  me: MeBody;
  organizationId: string;
  schoolName(id: string): string;
}) {
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [older, setOlder] = useState<AdminStudentsBody[]>([]);
  const [failure, setFailure] = useState<Failure | null>(null);
  const first = useLoad(`${organizationId}:students:${q}`, () => api.adminStudents(organizationId, q));
  const [dialog, setDialog] = useState<{ what: "supports" | "helpers"; student: AdminStudentBody } | null>(null);
  const pages = first.data ? [first.data, ...older] : [];
  const students = pages.flatMap((p) => p.students);
  const next = pages.at(-1)?.next;
  const search = (event: FormEvent) => {
    event.preventDefault();
    setOlder([]);
    setQ(typed.trim());
  };
  return (
    <section aria-labelledby="students-heading" className={`${STACK} items-stretch!`}>
      <h2 id="students-heading" className="m-0 text-(length:--mc-text-lg)">
        Students
      </h2>
      <form noValidate className={`${STACK} w-full`} onSubmit={search}>
        <NameField label="Find a student by name" value={typed} maxLength={80} onChange={setTyped} />
        <Button type="submit">Search</Button>
      </form>
      <Problem failure={first.failure ?? failure} onRetry={() => void first.reload()} />
      {first.data && !students.length ? <p className="m-0">No students to show.</p> : null}
      <ul className={LIST} aria-labelledby="students-heading">
        {students.map((s) => (
          <li key={s.id} className="flex flex-col items-start gap-1">
            <span className={WRAP}>
              <b>{s.name}</b>
              {schoolName(s.organizationId) ? `, ${schoolName(s.organizationId)}` : ""}
            </span>
            <ul className="m-0 flex list-none flex-wrap gap-(--mc-size-gap) p-0" aria-label={`Classes of ${s.name}`}>
              {s.classes.map((c) => (
                <li key={c.id} className="flex flex-wrap gap-(--mc-size-gap)">
                  <Go to={{ name: "work", classId: c.id }} className={LINK} label={`Work in ${c.name}, ${s.name}`}>
                    Work in {c.name}
                  </Go>
                  <Go to={{ name: "goals", classId: c.id }} className={LINK} label={`Goals in ${c.name}, ${s.name}`}>
                    Goals in {c.name}
                  </Go>
                </li>
              ))}
            </ul>
            <span className="flex flex-wrap gap-(--mc-size-gap)">
              <Button aria-haspopup="dialog" onClick={() => setDialog({ what: "supports", student: s })}>
                Supports<span className="sr-only"> of {s.name}</span>
              </Button>
              <Button aria-haspopup="dialog" onClick={() => setDialog({ what: "helpers", student: s })}>
                Case managers<span className="sr-only"> of {s.name}</span>
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {next ? (
        <Button
          onClick={() =>
            void api
              .adminStudents(organizationId, q, next)
              .then((page) => setOlder((now) => [...now, page]))
              .catch((caught: unknown) => setFailure(failureOf(caught)))
          }
        >
          Load more
        </Button>
      ) : null}
      {dialog?.what === "supports" ? (
        <Supports student={dialog.student} userId={me.user.id} readOnly onClose={() => setDialog(null)} />
      ) : null}
      {dialog?.what === "helpers" ? <CaseManagers student={dialog.student} onClose={() => setDialog(null)} /> : null}
    </section>
  );
}

const KINDS = { class: "the class", student: "", teacher: "the teacher", organization: "the list of" } as const;

function logWords(line: AdminLogBody["lines"][number]): string {
  const who = line.admin ?? "A deleted account";
  const { kind, name } = line.target;
  const what =
    kind === "organization"
      ? `read the lists of ${name ?? "a school"}`
      : `opened ${[KINDS[kind], name ?? (kind === "student" ? "a student" : "that is gone")].filter(Boolean).join(" ")}`;
  return `${who} ${what}${line.className && kind !== "class" ? ` in ${line.className}` : ""}.`;
}

function AdminLog({ organizationId }: { organizationId: string }) {
  const first = useLoad(`${organizationId}:log`, () => api.adminLog(organizationId));
  const [older, setOlder] = useState<AdminLogBody[]>([]);
  const [failure, setFailure] = useState<Failure | null>(null);
  const pages = first.data ? [first.data, ...older] : [];
  const lines = pages.flatMap((p) => p.lines);
  const next = pages.at(-1)?.next;
  return (
    <section aria-labelledby="admin-log-heading" className={`${STACK} items-stretch!`}>
      <h2 id="admin-log-heading" className="m-0 text-(length:--mc-text-lg)">
        Admin log
      </h2>
      <p className="m-0">What admins have opened. Only admins see this; teachers don't.</p>
      <p className="m-0">
        <Button
          onClick={() => {
            setOlder([]);
            void first.reload();
          }}
        >
          Refresh the log
        </Button>
      </p>
      <Problem failure={first.failure ?? failure} onRetry={() => void first.reload()} />
      {first.data && !lines.length ? <p className="m-0">Nothing yet.</p> : null}
      <ul className={LIST} aria-label="Admin log">
        {lines.map((line) => (
          <li key={line.id} className={ROW}>
            <span className={WRAP}>{logWords(line)}</span>
            <span className="text-muted">{logTime(line.at)}</span>
          </li>
        ))}
      </ul>
      {next ? (
        <Button
          onClick={() =>
            void api
              .adminLog(organizationId, next)
              .then((page) => setOlder((now) => [...now, page]))
              .catch((caught: unknown) => setFailure(failureOf(caught)))
          }
        >
          Load more
        </Button>
      ) : null}
    </section>
  );
}
