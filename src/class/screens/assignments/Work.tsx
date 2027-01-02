/** A class's Work tab: the grid of marks, with what can still be done about each thing given at its head. */
import { CalendarClock, ClipboardList, KeyRound, MoreHorizontal, Pencil, Undo2, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import type { MeBody } from "../../../../shared/auth";
import type { ClassBody } from "../../../../shared/classes";
import type { Question } from "../../../../shared/questions";
import type { GivenDetail, GivenSummary } from "../../../../shared/replies";
import { announce } from "../../../a11y/announcer";
import { Button, Dialog, Menu, Switch, type MenuItem } from "../../../ui/base";
import { dateOf, endOf } from "../../logic/assignments/dates";
import { api } from "../../logic/endpoints";
import { may } from "../../logic/permissions";
import { watchGrid } from "../../logic/marking/watch";
import { createQuestionSet } from "../../logic/questions/set";
import { useAction, useLoad } from "../hooks";
import { Grid } from "../marking/Grid";
import { useReadOnly } from "../keeping/useReadOnly";
import { Editor } from "../questions/Editor";
import { Words } from "../questions/parts";
import { TypeIcon } from "../questions/TypeIcon";
import { CHECK, CHECKBOX, Confirm, Empty, Go, Loading, PRIMARY_LINK, Problem, Said, WRAP } from "../ui";
import { DateField } from "./DateField";

type Open =
  | { what: "back"; given: GivenSummary }
  | { what: "due"; given: GivenSummary; locks: boolean }
  | { what: "release" | "add" | "correct"; given: GivenSummary; detail: GivenDetail }
  | {
      what: "fix";
      given: GivenSummary;
      detail: GivenDetail;
      question: Question;
      set: ReturnType<typeof createQuestionSet>;
    };

function DueDialog({
  given,
  locks,
  onSave,
  onClose,
  busy,
  failure,
}: {
  given: GivenSummary;
  locks: boolean;
  onSave(due: number | null, lock: boolean): void;
  onClose(): void;
  busy: boolean;
  failure: Parameters<typeof Problem>[0]["failure"];
}) {
  const [due, setDue] = useState(dateOf(given.due));
  const [lock, setLock] = useState(locks);
  return (
    <Dialog
      open
      title="Due date and lock"
      onClose={onClose}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" aria-disabled={busy} onClick={() => !busy && onSave(endOf(due), lock)}>
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col tgap-3">
        <DateField label="Due date" value={due} onChange={setDue} />
        <Switch
          className="-mx-3 w-[calc(100%+1.5rem)]!"
          label="Lock after the due date"
          checked={lock}
          onCheckedChange={setLock}
        />
        <Problem failure={failure} />
      </div>
    </Dialog>
  );
}

function AddDialog({
  detail,
  classId,
  onAdd,
  onClose,
  busy,
  failure,
}: {
  detail: GivenDetail;
  classId: string;
  onAdd(ids: string[]): void;
  onClose(): void;
  busy: boolean;
  failure: Parameters<typeof Problem>[0]["failure"];
}) {
  const roster = useLoad(classId, () => api.students(classId));
  const [ids, setIds] = useState<string[]>([]);
  const without = roster.data?.students.filter((s) => !detail.students.some((d) => d.studentId === s.id)) ?? [];
  return (
    <Dialog
      open
      title="Add students"
      onClose={onClose}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            aria-disabled={busy || !ids.length}
            onClick={() => !busy && ids.length && onAdd(ids)}
          >
            Give it to them
          </Button>
        </>
      }
    >
      <div className="flex flex-col tgap-1">
        {roster.data && !without.length ? <p className="m-0">Everyone in the class has it.</p> : null}
        {without.map((s) => (
          <label key={s.id} className={CHECK}>
            <input
              type="checkbox"
              className={CHECKBOX}
              checked={ids.includes(s.id)}
              onChange={(e) => setIds(e.target.checked ? [...ids, s.id] : ids.filter((id) => id !== s.id))}
            />
            <span className={WRAP}>{s.name}</span>
          </label>
        ))}
        <Problem failure={roster.failure ?? failure} />
      </div>
    </Dialog>
  );
}

export function Work({ me, c }: { me: MeBody; c: ClassBody }) {
  const userId = me.user.id;
  const { data, failure, reload } = useLoad(c.id, () => api.given(c.id));
  const [open, setOpen] = useState<Open | null>(null);
  const [notice, setNotice] = useState("");
  const action = useAction();
  const { ro } = useReadOnly();
  const [watch] = useState(() =>
    watchGrid({ students: () => api.students(c.id), given: () => api.given(c.id), detail: api.givenDetail }),
  );
  useEffect(() => watch.start(), [watch]);
  const close = () => {
    setOpen(null);
    action.clear();
  };
  const done = (said: string) => {
    close();
    setNotice(said);
    announce(said);
    void reload();
    void watch.reload();
  };
  const withDetail = (given: GivenSummary, what: "release" | "add" | "correct") =>
    void action.run(async () => setOpen({ what, given, detail: await api.givenDetail(given.id) }));
  const manage = may(c).change;
  const given = new Map(data?.given.map((g) => [g.id, g]));
  const actionsFor = (g: GivenSummary): MenuItem[] => [
    {
      label: "Change due date or lock",
      icon: <CalendarClock />,
      disabled: ro,
      onSelect: () =>
        void action.run(async () =>
          setOpen({ what: "due", given: g, locks: (await api.givenDetail(g.id)).settings.lockAfterDue }),
        ),
    },
    ...(g.releasedAt === null
      ? [{ label: "Release the answers", icon: <KeyRound />, disabled: ro, onSelect: () => withDetail(g, "release") }]
      : []),
    { label: "Correct a question", icon: <Pencil />, disabled: ro, onSelect: () => withDetail(g, "correct") },
    { label: "Add students", icon: <UserPlus />, disabled: ro, onSelect: () => withDetail(g, "add") },
    { label: "Take it back", icon: <Undo2 />, onSelect: () => setOpen({ what: "back", given: g }) },
  ];
  return (
    <div className="flex flex-col tgap-4">
      <Said>{notice}</Said>
      <Problem failure={failure ?? (open ? null : action.failure)} onRetry={() => void reload()} />
      {!data && !failure ? <Loading /> : null}
      {data && !data.given.length ? (
        <Empty
          icon={<ClipboardList />}
          action={
            manage ? (
              <Go to={{ name: "assignments" }} className={PRIMARY_LINK}>
                Go to your assignments
              </Go>
            ) : undefined
          }
        >
          <p className="m-0 font-semibold">Nothing has been given to this class yet.</p>
          {manage ? <p className="m-0 mt-1 text-muted">Open an assignment, then give it to this class.</p> : null}
        </Empty>
      ) : null}
      <Grid
        classId={c.id}
        watch={watch}
        released={(id) => Boolean(given.get(id)?.releasedAt)}
        menuFor={(id, title) => {
          const g = given.get(id);
          return manage && g ? (
            <Menu
              variant="quiet"
              align="end"
              iconOnly
              icon={<MoreHorizontal size={20} />}
              aria-label={`Actions for ${title}`}
              items={actionsFor(g)}
            />
          ) : null;
        }}
      />

      {open?.what === "due" ? (
        <DueDialog
          given={open.given}
          locks={open.locks}
          busy={action.busy}
          failure={action.failure}
          onClose={close}
          onSave={(due, lockAfterDue) =>
            void action.run(async () => {
              await api.changeGiven(userId, open.given.id, { due, lockAfterDue });
              done("Due date saved");
            })
          }
        />
      ) : null}
      {open?.what === "release" ? (
        <Confirm
          heading="Release the answers?"
          confirm="Release"
          keep="Not yet"
          busy={action.busy}
          failure={action.failure}
          onClose={close}
          onConfirm={() =>
            void action.run(async () => {
              await api.changeGiven(userId, open.given.id, { released: true });
              done("Answers released");
            })
          }
        >
          <p>
            The answers show to a student once they have handed in{open.given.test ? " or their time has run out" : ""}.
          </p>
          <p>
            {open.detail.students.filter((s) => s.status === "handed_in").length} of {open.detail.students.length} have
            handed in now. The others see them after they do.
          </p>
          <p>This can't be taken back.</p>
        </Confirm>
      ) : null}
      {open?.what === "add" ? (
        <AddDialog
          detail={open.detail}
          classId={c.id}
          busy={action.busy}
          failure={action.failure}
          onClose={close}
          onAdd={(ids) =>
            void action.run(async () => {
              await api.addToGiven(userId, open.given.id, ids, {});
              done(`Given to ${ids.length} more`);
            })
          }
        />
      ) : null}
      {open?.what === "correct" ? (
        <Dialog open title="Correct a question" onClose={close}>
          <div className="flex flex-col tgap-1">
            <p className="m-0 mb-1 leading-snug text-muted">
              Answers already handed in are checked again. Marks you typed stay.
            </p>
            {open.detail.questions.map((question, i) => (
              <Button
                key={question.id}
                variant="quiet"
                icon={<TypeIcon type={question.type} />}
                className="justify-start! px-2! text-start"
                onClick={() =>
                  void action.run(async () => {
                    const keys = await api.givenKeys(open.given.id, open.detail.questions);
                    const set = createQuestionSet({ mode: "make", questions: open.detail.questions, keys });
                    setOpen({ what: "fix", given: open.given, detail: open.detail, question, set });
                  })
                }
              >
                <span className={`leading-snug ${WRAP}`}>
                  Question {i + 1}: <Words text={question.prompt} />
                </span>
              </Button>
            ))}
            <Problem failure={action.failure} />
          </div>
        </Dialog>
      ) : null}
      {open?.what === "fix" ? (
        <Editor
          set={open.set}
          id={open.question.id}
          name="Correction"
          onClose={close}
          onSave={(question, key) => {
            void action.run(async () => {
              await api.correctGiven(userId, open.given.id, [question], key ? { [question.id]: key } : {});
              done("Correction sent");
            });
            return true;
          }}
        />
      ) : null}
      {open?.what === "fix" ? <Problem failure={action.failure} /> : null}
      {open?.what === "back" ? (
        <Confirm
          heading="Take it back?"
          confirm="Take it back"
          busy={action.busy}
          failure={action.failure}
          onClose={close}
          onConfirm={() =>
            void action.run(async () => {
              await api.takeBack(userId, open.given.id);
              done("Taken back");
            })
          }
        >
          <p className={WRAP}>
            <b>{open.given.title}</b> is removed from this class, and every student's work on it goes too. It can't be
            brought back.
          </p>
        </Confirm>
      ) : null}
    </div>
  );
}
