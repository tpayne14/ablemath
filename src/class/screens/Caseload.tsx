/** A case manager's students: the caseload, asking for a student by name, and each student across their classes. */
import { useState, type FormEvent } from "react";
import type { MeBody } from "../../../shared/auth";
import type { CaseloadBody, CaseloadSearchBody } from "../../../shared/caseload";
import { Button } from "../../ui/base";
import { ApiFailure, failureOf, type Failure } from "../logic/api";
import { api } from "../logic/endpoints";
import { navigate } from "../logic/router";
import { inSchool } from "../logic/tiers";
import { Supports } from "./assignments/Supports";
import { focusHeading } from "./focus";
import { Hint } from "./goals/fields";
import { useAction, useLoad } from "./hooks";
import { DownloadRecord } from "./keeping/Download";
import { setNotice } from "./notice";
import { Requests } from "./Requests";
import { Confirm, Go, LINK, LIST, NameField, Problem, ROW, Screen, STACK, WRAP } from "./ui";
import { sentence } from "./words";

const HINT = { kind: "mode", mode: "caseload" } as const;
const STUDENT_HINT = { kind: "mode", mode: "caseloadStudent" } as const;

export function Caseload({ me }: { me: MeBody }) {
  const { data, failure, reload } = useLoad("caseload", () => api.caseload());
  const action = useAction();
  const [said, setSaid] = useState("");
  if (!inSchool(me)) {
    return (
      <Screen heading="There's nothing here">
        <p className="m-0">Caseloads are part of a school or district license.</p>
        <Go to={{ name: "plans" }}>See plans</Go>
      </Screen>
    );
  }
  return (
    <Screen heading="Your caseload">
      <Hint context={HINT} />
      <Problem failure={failure} onRetry={() => void reload()} />
      <section aria-labelledby="mine-heading" className={`${STACK} items-stretch!`}>
        <h2 id="mine-heading" className="m-0 text-(length:--mc-text-lg)">
          Students on your caseload
        </h2>
        {data && !data.students.length ? <p className="m-0">None yet.</p> : null}
        <ul className={LIST} aria-labelledby="mine-heading">
          {data?.students.map((s) => (
            <li key={s.id} className={ROW}>
              <Go to={{ name: "caseload-student", studentId: s.id }}>{s.name}</Go>
              <span className={`text-muted ${WRAP}`}>{s.classes.map((c) => c.name).join(", ") || "No classes"}</span>
            </li>
          ))}
        </ul>
      </section>
      <Ask mine={data} onAsked={reload} />
      <p role="status" className="m-0 font-bold">
        {said}
      </p>
      <Problem failure={action.failure} />
      {data?.requests.length ? (
        <section aria-labelledby="waiting-heading" className={`${STACK} items-stretch!`}>
          <h2 id="waiting-heading" className="m-0 text-(length:--mc-text-lg)">
            Waiting for an answer
          </h2>
          <ul className={LIST} aria-labelledby="waiting-heading">
            {data.requests.map((r) => (
              <li key={r.id} className={ROW}>
                <span className={WRAP}>{r.name}</span>
                <Button
                  aria-disabled={action.busy}
                  onClick={() =>
                    void action.run(async () => {
                      await api.declineRequest(r.id);
                      setSaid(sentence(`You withdrew your request for ${r.name}`));
                      await reload();
                      focusHeading();
                    })
                  }
                >
                  Withdraw<span className="sr-only"> the request for {r.name}</span>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {data ? <Requests requests={data.toAnswer} onAnswered={reload} /> : null}
    </Screen>
  );
}

/** A name search across the school or district, and asking for one of them. */
function Ask({ mine, onAsked }: { mine: CaseloadBody | null; onAsked(): Promise<unknown> }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<CaseloadSearchBody["students"] | null>(null);
  const [said, setSaid] = useState("");
  const [short, setShort] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (what: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      await what();
    } catch (caught) {
      setFailure(failureOf(caught));
    }
    setBusy(false);
  };
  const search = (event: FormEvent) => {
    event.preventDefault();
    setSaid("");
    if (q.trim().length < 2) return setShort(true);
    setShort(false);
    void run(async () => setFound((await api.findStudents(q.trim())).students));
  };
  const have = new Set(mine?.students.map((s) => s.id));
  const waiting = new Set(mine?.requests.map((r) => r.studentId));
  return (
    <section aria-labelledby="ask-heading" className={`${STACK} items-stretch!`}>
      <h2 id="ask-heading" className="m-0 text-(length:--mc-text-lg)">
        Ask to add a student
      </h2>
      <p className={`m-0 ${WRAP}`}>A teacher of the student or an admin says yes or no.</p>
      <form noValidate className={`${STACK} w-full`} onSubmit={search}>
        <NameField
          label="Student's name"
          value={q}
          maxLength={80}
          onChange={setQ}
          error={short ? "Type at least two letters." : ""}
        />
        <Button type="submit" variant="primary" aria-disabled={busy}>
          Search
        </Button>
      </form>
      <p role="status" className="m-0 font-bold">
        {said || (found && !found.length ? "No student of that name." : "")}
      </p>
      <Problem failure={failure} />
      {found?.length ? (
        <ul className={LIST} aria-label="Students found">
          {found.map((s) => (
            <li key={s.id} className={ROW}>
              <span className={WRAP}>
                <b>{s.name}</b>
                <br />
                {s.school}
              </span>
              {have.has(s.id) ? (
                <span className="text-muted">On your caseload</span>
              ) : waiting.has(s.id) ? (
                <span className="text-muted">Asked</span>
              ) : (
                <Button
                  aria-disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await api.askForStudent(s.id).catch((caught: unknown) => {
                        if (failureOf(caught) === "conflict") throw new ApiFailure("conflict");
                        throw caught;
                      });
                      setSaid(sentence(`Asked for ${s.name}`));
                      await onAsked();
                    })
                  }
                >
                  Ask<span className="sr-only"> for {s.name}</span>
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function CaseloadStudent({ me, studentId }: { me: MeBody; studentId: string }) {
  const { data, failure, reload } = useLoad(studentId, () => api.caseload());
  const [supports, setSupports] = useState(false);
  const [record, setRecord] = useState<{ classId: string; name: string } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const action = useAction();
  const student = data?.students.find((s) => s.id === studentId);
  if (!student) {
    return (
      <Screen heading={data ? "That student isn't on your caseload" : null}>
        <Problem failure={failure} onRetry={() => void reload()} />
        <Go to={{ name: "caseload" }}>Your caseload</Go>
      </Screen>
    );
  }
  return (
    <Screen heading={student.name}>
      <Hint context={STUDENT_HINT} />
      <Go to={{ name: "caseload" }}>Your caseload</Go>
      <p className="m-0">
        <Button aria-haspopup="dialog" onClick={() => setSupports(true)}>
          Supports
        </Button>
      </p>
      {student.classes.length ? null : <p className="m-0">They are in no class now.</p>}
      {student.classes.map((c) => (
        <section
          key={c.id}
          aria-label={c.name}
          className="flex flex-col items-start gap-(--mc-size-gap) rounded-(--mc-radius) border-(length:--mc-border-width) border-solid border-line p-3"
        >
          <h2 className={`m-0 text-(length:--mc-text-lg) ${WRAP}`}>{c.name}</h2>
          <Go to={{ name: "work", classId: c.id }} className={LINK} label={`Work in ${c.name}`}>
            Work
          </Go>
          <Go to={{ name: "goals", classId: c.id }} className={LINK} label={`Goals in ${c.name}`}>
            Goals
          </Go>
          <Button aria-haspopup="dialog" onClick={() => setRecord({ classId: c.id, name: c.name })}>
            Download their record<span className="sr-only"> in {c.name}</span>
          </Button>
        </section>
      ))}
      <Button variant="danger" aria-haspopup="dialog" onClick={() => setLeaving(true)}>
        Take off my caseload
      </Button>
      {supports ? <Supports student={student} userId={me.user.id} onClose={() => setSupports(false)} /> : null}
      {record ? (
        <DownloadRecord
          c={{ id: record.classId, name: record.name }}
          userId={me.user.id}
          student={student}
          onClose={() => setRecord(null)}
        />
      ) : null}
      {leaving ? (
        <Confirm
          heading="Take this student off your caseload?"
          confirm="Take off"
          keep="Keep them"
          busy={action.busy}
          failure={action.failure}
          onClose={() => {
            setLeaving(false);
            action.clear();
          }}
          onConfirm={() =>
            void action.run(async () => {
              await api.dropStudent(student.id, me.user.id);
              setNotice(`${student.name} is no longer on your caseload.`);
              navigate({ name: "caseload" }, { replace: true });
            })
          }
        >
          <p>You will no longer see {student.name}'s work, supports or goals. To have them back you would ask again.</p>
        </Confirm>
      ) : null}
    </Screen>
  );
}
