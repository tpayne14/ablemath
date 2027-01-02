/** Adding students by typing, pasting or a CSV file, checking first whether some are students one already teaches. */
import { FileUp, Plus } from "lucide-react";
import { useState, type ChangeEvent } from "react";
import type { ClassBody } from "../../../shared/classes";
import { ROSTER_MAX, type RosterRow } from "../../../shared/roster";
import { Button } from "../../ui/base";
import { FIELD, FOCUS_RING } from "../../ui/base/styles";
import { api } from "../logic/endpoints";
import { may } from "../logic/permissions";
import { navigate } from "../logic/router";
import type { Failure } from "../logic/api";
import { findCandidates, readRoster, reusedNames, sendable, toAdd, type Candidate } from "../logic/roster";
import { useAction } from "./hooks";
import { useReadOnly } from "./keeping/useReadOnly";
import { setNotice } from "./notice";
import { Person, UNDER_NAME } from "./Person";
import { Banner, CARD, CHECK, CHECKBOX, Go, Problem, QUIET_LINK, ROW, WRAP } from "./ui";
import { NAME_PROBLEMS } from "./words";

const EXAMPLE = "First name,Last name,Email\nMaya,R.,maya@school.test\nMaximiliano-Alexander,V.,";

/** Why nothing was added. With emails, a conflict is about one of them. */
function Refused({ failure, emails }: { failure: Failure | null; emails: boolean }) {
  return failure === "conflict" && emails ? (
    <Banner tone="problem" role="alert">
      Nothing was added. One of the emails belongs to another student here, or to someone who teaches or helps in this
      class. Check the emails and try again.
    </Banner>
  ) : (
    <Problem failure={failure} />
  );
}

export function AddStudents({ c }: { c: ClassBody }) {
  const [input, setInput] = useState("");
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [fileNote, setFileNote] = useState("");
  const action = useAction();
  const roster = readRoster(input);

  const { off } = useReadOnly();
  if (!may(c).change) return <Banner tone="info">Students can't be added to this class.</Banner>;

  const send = async (list: Candidate[]) => {
    const added = await api.addStudents(c.id, toAdd(list));
    const n = added.students.length;
    const reused = reusedNames(list, added.students).map(
      (r) => ` ${r.email} is already ${r.name}'s, so ${r.typed} is that record.`,
    );
    setNotice((n === 1 ? "1 student added." : `${n} students added.`) + reused.join(""));
    navigate({ name: "students", classId: c.id });
  };

  const add = () =>
    action.run(async () => {
      const found = await findCandidates(c.id, roster);
      if (found.some((f) => f.matches.length)) setCandidates(found);
      else await send(found);
    });

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setInput(await file.text());
    setFileNote(`${file.name} is in the box above. Check it, then add.`);
    event.target.value = "";
  };

  if (candidates) {
    const set = (index: number, sameAs: string | null) =>
      setCandidates(candidates.map((x, i) => (i === index ? { ...x, sameAs } : x)));
    return (
      <div className="flex flex-col tgap-4">
        <p className="m-0">
          Some of these names are students you already teach. Choose the same student to keep them as one person.
        </p>
        <ul className="m-0 grid w-full list-none tgap-3 p-0 md:grid-cols-2" aria-label="Possible matches">
          {candidates.map((candidate, index) =>
            candidate.matches.length ? (
              <li key={index} className={ROW}>
                <fieldset className="m-0 min-w-0 border-0 p-0">
                  <legend className={`mb-1 p-0 font-semibold ${WRAP}`}>{candidate.name}</legend>
                  <div className="flex flex-col gap-(--mc-size-gap)">
                    {[null, ...candidate.matches].map((studentId, n) => (
                      <label key={n} className={CHECK}>
                        <input
                          type="radio"
                          name={`match-${index}`}
                          className={CHECKBOX}
                          checked={candidate.sameAs === studentId}
                          onChange={() => set(index, studentId)}
                        />
                        <span className={WRAP}>
                          {studentId === null
                            ? "A new student"
                            : `The student you already teach${candidate.matches.length > 1 ? ` (${n})` : ""}`}
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </li>
            ) : null,
          )}
        </ul>
        <Refused failure={action.failure} emails={candidates.some((x) => x.email !== undefined)} />
        <p className="m-0 flex flex-wrap tgap-2">
          <Button
            variant="primary"
            aria-disabled={action.busy}
            onClick={() => void action.run(() => send(candidates))}
            {...off}
          >
            Add students
          </Button>
          <Button variant="quiet" onClick={() => setCandidates(null)}>
            Back to the list
          </Button>
        </p>
      </div>
    );
  }

  const count = roster.rows.length;
  const emails = roster.rows.filter((r) => r.email !== undefined).length;
  return (
    <div className="grid items-start tgap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className={`flex flex-col tgap-4 ${CARD}`}>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="names" className="font-semibold">
            Names, one on each line
          </label>
          <span id="names-hint" className="leading-snug text-muted">
            Type them or paste a list. A first name and last initial is enough. To let a student sign in with Google,
            add their school email after a comma: Maya R., maya@school.test
          </span>
          <textarea
            id="names"
            rows={6}
            aria-describedby="names-hint"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setFileNote("");
            }}
            className={`field-sizing-content mt-1 min-h-36 lg:max-h-[60dvh] w-full p-3 ${FIELD}`}
          />
        </div>
        <div role="status" className="flex flex-col tgap-2">
          {count ? (
            <p className="m-0 leading-snug">
              <b className="font-semibold">{count === 1 ? "1 name." : `${count} names.`}</b>
              {emails ? ` ${emails} with a school email.` : ""}
              {roster.rows.some((r) => r.duplicate)
                ? " Some names are there twice: that's fine if they're two people."
                : ""}
            </p>
          ) : null}
          {roster.tooMany ? (
            <Banner tone="problem">That is more than {ROSTER_MAX} names. Add them in two goes.</Banner>
          ) : null}
          {roster.problems.length ? (
            <Banner tone="problem">
              <ul className="m-0 flex list-none flex-col tgap-1 p-0">
                {roster.problems.slice(0, 5).map((p) => (
                  <li key={`${p.line}-${p.problem}`}>
                    Line {p.line} {NAME_PROBLEMS[p.problem]}.
                  </li>
                ))}
              </ul>
            </Banner>
          ) : null}
        </div>
        <Refused failure={action.failure} emails={emails > 0} />
        <p className="m-0 flex flex-wrap items-center tgap-2">
          <Button
            variant="primary"
            icon={<Plus size={20} />}
            aria-disabled={action.busy || !sendable(roster)}
            onClick={() => void add()}
            {...off}
          >
            Add students
          </Button>
          <Go to={{ name: "students", classId: c.id }} className={QUIET_LINK}>
            Cancel
          </Go>
        </p>
      </div>
      <div className="flex min-w-0 flex-col tgap-4">
        {count ? <ReadAs rows={roster.rows} /> : null}
        <div className={`flex flex-col tgap-2 ${CARD}`}>
          <label htmlFor="csv" className="font-semibold">
            Or choose a CSV file
          </label>
          <span id="csv-hint" className="text-muted">
            Lay it out like this:
          </span>
          <pre className="m-0 w-full overflow-x-auto rounded-(--mc-radius) bg-surface-2 p-3 text-(length:--mc-text-sm) leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
            {EXAMPLE}
          </pre>
          {/* The browser's own file button, unseen, covers the area: it is pressed, and takes a file dropped on it. */}
          <div className="relative flex min-h-(--mc-size-target) items-center gap-3 rounded-(--mc-radius) border border-dashed border-border px-4 py-3 leading-snug font-medium transition-colors duration-(--mc-duration-fast) hover:border-accent hover:bg-selected has-[:focus-visible]:outline-(length:--mc-focus-width) has-[:focus-visible]:outline-offset-(--mc-focus-offset) has-[:focus-visible]:outline-focus has-[:focus-visible]:outline-solid">
            <FileUp size={20} aria-hidden="true" className="shrink-0 text-accent" />
            <span className={WRAP}>
              Choose a file<span className="hidden lg:inline">, or drop it here</span>
            </span>
            <input
              id="csv"
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              aria-describedby="csv-hint"
              onChange={(e) => void choose(e)}
              className="absolute inset-0 size-full cursor-pointer text-[1px] opacity-0"
            />
          </div>
          <p role="status" className="m-0 leading-snug font-medium empty:hidden">
            {fileNote}
          </p>
        </div>
      </div>
    </div>
  );
}

/** The students as they will be added, beside what was typed: a slip such as an email without its @ shows at once. */
function ReadAs({ rows }: { rows: readonly RosterRow[] }) {
  return (
    <section
      aria-labelledby="read-heading"
      className="flex min-w-0 flex-col rounded-(--mc-radius-lg) border border-solid border-line bg-raised pt-4 shadow-(--mc-shadow-card)"
    >
      <h2 id="read-heading" className="m-0 px-5 pb-2 font-semibold">
        They will be added as
      </h2>
      <ul
        aria-labelledby="read-heading"
        // A long list scrolls, so the keyboard has to reach it.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        className={`m-0 flex max-h-[38dvh] list-none flex-col tgap-1 overflow-y-auto rounded-b-(--mc-radius-lg) px-5 pt-1 pb-4 ${FOCUS_RING}`}
      >
        {rows.map((row) => (
          <li key={row.line} className="mc-arrive py-0.5">
            <Person name={row.name}>{row.email ? <span className={UNDER_NAME}>{row.email}</span> : null}</Person>
          </li>
        ))}
      </ul>
    </section>
  );
}
