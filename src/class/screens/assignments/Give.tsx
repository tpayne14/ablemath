/**
 * Giving it out: to a class or some of its students, with a due date, who answers fewer questions, and a look at what a
 * student will see. Nothing is given until this device's work is all saved online.
 */
import { Eye, Send, Users } from "lucide-react";
import { useState } from "react";
import { useStore } from "zustand";
import type { MeBody } from "../../../../shared/auth";
import type { ClassBody, StudentBody } from "../../../../shared/classes";
import type { Question } from "../../../../shared/questions";
import { Button, Dialog, SegmentedControl, ToggleButton } from "../../../ui/base";
import { announce } from "../../../a11y/announcer";
import { everyOther, leaveOut, notReady, previewFor, type NotReady } from "../../logic/assignments/give";
import type { OpenAssignment } from "../../logic/assignments/open";
import { dateOf, endOf } from "../../logic/assignments/dates";
import { api } from "../../logic/endpoints";
import { may } from "../../logic/permissions";
import { createQuestionSet } from "../../logic/questions/set";
import { navigate } from "../../logic/router";
import { useAction, useLoad } from "../hooks";
import { ReadOnly, ReadOnlyNotice } from "../keeping/readOnly";
import { useReadOnly } from "../keeping/useReadOnly";
import { setNotice } from "../notice";
import { QuestionContent } from "../questions/QuestionCard";
import { Person } from "../Person";
import { Banner, Card, CARD, CHECK, CHECKBOX, Empty, Go, Loading, PRIMARY_LINK, Problem, Select, WRAP } from "../ui";
import { dayOf } from "../words";
import { DateField } from "./DateField";

const WHY: Record<NotReady, string> = {
  "no-questions": "Add a question first.",
  clash: "Something was changed in two places. Choose which to keep, above.",
  unplaced: "A question has no box on the board. Put it on the board or delete it, above.",
  "empty-box": "A box has no question. Remove it, above.",
  "missing-key": "A question has no right answer. Edit it.",
  "questions-not-saved": "The questions aren't saved online yet.",
  "board-not-saved": "The board isn't saved online yet.",
};

/** Questions as one student might see them: no key is here to show. */
function Example({ questions, showPoints }: { questions: Question[]; showPoints: boolean }) {
  const [set] = useState(() => createQuestionSet({ mode: "answer", questions, showPoints }));
  return (
    <ol className="mc-rows m-0 flex list-none flex-col p-0">
      {questions.map((q, i) => (
        <li key={q.id} className="flex flex-col tgap-2 py-4">
          <h3 className="m-0 text-(length:--mc-text-sm) font-semibold text-muted">Question {i + 1}</h3>
          <QuestionContent set={set} id={q.id} name={`Question ${i + 1}`} />
        </li>
      ))}
    </ol>
  );
}

const hash = (text: string) => [...text].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

export function Give({ me, open }: { me: MeBody; open: OpenAssignment }) {
  const saved = open.state().saved;
  const content = saved.mine;
  useStore(open.board.workspace.store, (s) => s.doc);
  const classes = useLoad<ClassBody[]>("classes", async () =>
    (await api.classes()).classes.filter(
      (c) => c.organizationId === saved.organizationId && c.status === "active" && may(c).change,
    ),
  );
  const [classId, setClassId] = useState("");
  const chosenClass = classes.data?.find((c) => c.id === classId) ?? classes.data?.[0];
  const students = useLoad<StudentBody[]>(chosenClass?.id ?? "", async () =>
    chosenClass ? (await api.students(chosenClass.id)).students : [],
  );
  const supports = useLoad<string[]>(`supports:${students.data?.map((s) => s.id).join()}`, async () => {
    const found = await Promise.all(
      (students.data ?? []).map(async (s) => ((await api.profile(s.id)).fewerQuestions ? s.id : null)),
    );
    return found.filter((id): id is string => id !== null);
  });
  const [who, setWho] = useState<"all" | "some">("all");
  const [some, setSome] = useState<string[]>([]);
  const [due, setDue] = useState(() => dateOf(content.settings.due));
  const [chosen, setChosen] = useState<Record<string, string[]>>({});
  const [preview, setPreview] = useState<string | null>(null);
  const [why, setWhy] = useState<NotReady[]>([]);
  const action = useAction();

  const all = students.data ?? [];
  const going = who === "all" ? all : all.filter((s) => some.includes(s.id));
  const profiled = new Set(supports.data ?? []);
  const questions = content.order.flatMap((id) => content.items[id]?.question ?? []);
  const fewer = going.filter((s) => profiled.has(s.id) || chosen[s.id]);
  const leftFor = (studentId: string) => leaveOut([studentId], profiled, chosen, questions)[studentId] ?? [];

  const give = () =>
    void action.run(async () => {
      setWhy([]);
      await open.flush();
      await open.board.sync.send();
      const problems = notReady(open.state().saved.mine, open.audit(), open.state(), open.board.sync.status());
      if (problems.length) {
        setWhy(problems);
        announce(`Not given yet. ${WHY[problems[0]!]}`, "assertive");
        return;
      }
      const made = await api.give(me.user.id, saved.id, {
        classId: chosenClass!.id,
        ...(who === "some" && { studentIds: going.map((s) => s.id) }),
        leaveOut: leaveOut(
          going.map((s) => s.id),
          profiled,
          chosen,
          questions,
        ),
        due: endOf(due),
      });
      setNotice(`Given to ${made.students} ${made.students === 1 ? "student" : "students"} in ${chosenClass!.name}`);
      navigate({ name: "work", classId: chosenClass!.id });
    });

  if (classes.data && !classes.data.length)
    return (
      <Empty
        icon={<Users />}
        action={
          <Go to={{ name: "classes" }} className={PRIMARY_LINK}>
            Go to your classes
          </Go>
        }
      >
        <p className="m-0 font-semibold">You have no class to give it to yet.</p>
        <p className="m-0 mt-1 text-muted">Make one, and add its students.</p>
      </Empty>
    );
  if (!classes.data)
    return classes.failure ? (
      <Problem failure={classes.failure} onRetry={() => void classes.reload()} />
    ) : (
      <Loading rows={2} />
    );
  const others = going.filter((s) => !fewer.includes(s));
  return (
    <ReadOnly organizationId={chosenClass!.organizationId}>
      <ReadOnlyNotice c={chosenClass!} />
      <div className="grid grid-cols-1 items-start tgap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-w-0 flex-col tgap-4">
          <Card heading="Who and when">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] tgap-4">
              <Select
                label="Class"
                value={chosenClass!.id}
                onChange={(id) => {
                  setClassId(id);
                  setSome([]);
                  setChosen({});
                }}
                options={classes.data.map((c) => ({ value: c.id, label: c.name }))}
              />
              <DateField label="Due date" value={due} onChange={setDue} />
            </div>
            <SegmentedControl
              // Its parts are one control (docs/design-system.md, section 5).
              className="seg self-start"
              label="To"
              value={who}
              onValueChange={setWho}
              options={[
                { value: "all", label: "The whole class" },
                { value: "some", label: "Some students" },
              ]}
            />
            {who === "some" ? (
              <fieldset data-anim="collapse" className="m-0 min-w-0 border-0 p-0">
                <legend className="sr-only">Students</legend>
                <div className="grid grid-cols-1 tgap-x-4 sm:grid-cols-2 xl:grid-cols-3">
                  {all.map((s) => (
                    <label key={s.id} className={CHECK}>
                      <input
                        type="checkbox"
                        className={CHECKBOX}
                        checked={some.includes(s.id)}
                        onChange={(e) => setSome(e.target.checked ? [...some, s.id] : some.filter((id) => id !== s.id))}
                      />
                      <span className={WRAP}>{s.name}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}
          </Card>
          <Card
            heading={`Fewer questions: ${fewer.length} ${fewer.length === 1 ? "student" : "students"}`}
            about={
              fewer.length
                ? "Press a question to leave it out, or to put it back."
                : "For a student whose supports say so, or anyone you choose. They start with every other question."
            }
          >
            {fewer.length ? (
              <div className="mc-rows">
                {fewer.map((s) => {
                  const left = chosen[s.id] ?? (profiled.has(s.id) ? everyOther(questions) : []);
                  return (
                    <fieldset
                      key={s.id}
                      data-anim="collapse"
                      className="m-0 flex min-w-0 flex-wrap items-center justify-between tgap-x-4 tgap-y-2 border-0 p-0 py-3"
                    >
                      <legend className="sr-only">{s.name} answers</legend>
                      <span className="min-w-0 flex-[1_1_10rem]" aria-hidden="true">
                        <Person name={s.name} />
                      </span>
                      <div className="flex flex-wrap tgap-1">
                        {questions.map((q, i) => {
                          const on = !left.includes(q.id);
                          return (
                            <ToggleButton
                              key={q.id}
                              pressed={on}
                              aria-label={`Question ${i + 1} for ${s.name}`}
                              className={`tabular-nums ${on ? "" : "text-muted line-through"}`}
                              onPressedChange={() =>
                                setChosen({
                                  ...chosen,
                                  [s.id]: on ? [...left, q.id] : left.filter((id) => id !== q.id),
                                })
                              }
                            >
                              {i + 1}
                            </ToggleButton>
                          );
                        })}
                      </div>
                    </fieldset>
                  );
                })}
              </div>
            ) : null}
            {others.length ? (
              <Select
                label="Give another student fewer"
                value=""
                onChange={(id) => {
                  if (id) setChosen({ ...chosen, [id]: everyOther(questions) });
                }}
                options={[
                  { value: "", label: "Choose a student" },
                  ...others.map((s) => ({ value: s.id, label: s.name })),
                ]}
              />
            ) : null}
          </Card>
        </div>
        <section aria-labelledby="give-heading" className={`flex flex-col tgap-3 lg:sticky lg:top-20 ${CARD}`}>
          <h2 id="give-heading" className="m-0 text-(length:--mc-text-lg) leading-snug font-semibold">
            {going.length ? "Ready to give" : "Choose who gets it"}
          </h2>
          <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] tgap-x-4 gap-y-1.5 leading-snug">
            {(
              [
                ["Questions", String(questions.length)],
                ["Students", String(going.length)],
                ["Due", endOf(due) === null ? "No due date" : dayOf(endOf(due)!)],
                [
                  "Checked",
                  content.settings.test
                    ? "A test"
                    : content.settings.check === "now"
                      ? "Right away"
                      : "After handing in",
                ],
              ] as const
            ).map(([name, value]) => (
              <div key={name} className="contents">
                <dt className="text-muted">{name}</dt>
                <dd className={`m-0 text-end font-medium ${WRAP}`}>{value}</dd>
              </div>
            ))}
          </dl>
          {why.length ? (
            <div role="alert" data-anim="collapse">
              <Banner tone="problem">
                <b className="font-semibold">Not given yet.</b>
                <ul className="m-0 mt-1 flex list-none flex-col tgap-1 p-0">
                  {why.map((reason) => (
                    <li key={reason}>{WHY[reason]}</li>
                  ))}
                </ul>
              </Banner>
            </div>
          ) : null}
          <Problem failure={action.failure} />
          <GiveButton
            disabled={action.busy || !going.length || !supports.data}
            onClick={() => !action.busy && going.length && supports.data && give()}
          />
          <Button icon={<Eye size={18} />} aria-haspopup="dialog" onClick={() => setPreview(going[0]?.id ?? "")}>
            See a student's view
          </Button>
        </section>
      </div>
      {preview !== null ? (
        <Dialog open title="What a student will see" onClose={() => setPreview(null)}>
          <div className="flex flex-col tgap-3">
            {going.length > 1 ? (
              <Select
                label="Student"
                value={preview}
                onChange={setPreview}
                options={going.map((s) => ({ value: s.id, label: s.name }))}
              />
            ) : null}
            <p className="m-0 text-(length:--mc-text-sm) leading-snug text-muted">
              An example. Made-up numbers and any shuffled order are drawn when you give it. Students also see the
              board.
            </p>
            <Example
              key={preview}
              questions={previewFor(content, hash(preview), leftFor(preview))}
              showPoints={content.settings.points}
            />
          </div>
        </Dialog>
      ) : null}
    </ReadOnly>
  );
}

/** Switched off for a class of a school with no live license (the notice above says why). */
function GiveButton({ disabled, onClick }: { disabled: boolean; onClick(): void }) {
  const { off } = useReadOnly();
  return (
    <Button size="key" variant="primary" icon={<Send size={18} />} aria-disabled={disabled} onClick={onClick} {...off}>
      Give assignment
    </Button>
  );
}
