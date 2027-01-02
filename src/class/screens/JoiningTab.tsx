/**
 * How students join a class: cards, personal codes and the class code as equal choices, who is waiting to be let in,
 * and when each student last joined.
 */
import { Hash, KeyRound, Maximize2, QrCode, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CardKind } from "../../../shared/join";
import type { ClassBody } from "../../../shared/classes";
import { Button, Dialog } from "../../ui/base";
import { ICON } from "../../ui/base/styles";
import { failureOf, type Failure } from "../logic/api";
import { api } from "../logic/endpoints";
import { inHalves, makeClassCards, watchWaitingList, type Asking, type PrintedCard } from "../logic/joining";
import { may } from "../logic/permissions";
import { CardSheet } from "./CardSheet";
import { focusHeading, focusIfLost } from "./focus";
import { useAction, useLoad } from "./hooks";
import { useReadOnly } from "./keeping/useReadOnly";
import { Person, UNDER_NAME } from "./Person";
import { Banner, Card, CARD, Confirm, Go, CONTROL_LINK, Problem, Said, Select, WRAP } from "./ui";
import { dayOf } from "./words";

const WAYS = {
  card: "with a card for their own device",
  "shared-card": "with a shared card",
  code: "with a personal code",
  "class-code": "with the class code",
} as const;

export function JoiningTab({ c }: { c: ClassBody }) {
  const [sheet, setSheet] = useState<PrintedCard[] | null>(null);
  if (!may(c).change)
    return <Banner tone="info">Only teachers and co-teachers of an open class can let students join.</Banner>;
  if (sheet) {
    return (
      <CardSheet
        cards={sheet}
        className={c.name}
        onDone={() => {
          setSheet(null);
          focusHeading();
        }}
      />
    );
  }
  return (
    <div className="flex flex-col tgap-4">
      <p className="m-0 text-muted">All three ways work the same. Use whichever suits each student.</p>
      <div className="grid tgap-4 md:grid-cols-2 lg:grid-cols-3">
        <ClassCards c={c} onCards={setSheet} />
        <WayCard
          icon={<KeyRound />}
          heading="Personal codes"
          id="personal-heading"
          about="Each student can have a short code of their own, which they type."
        >
          <p className="m-0 leading-snug">Make one from a student's menu.</p>
          <Go to={{ name: "students", classId: c.id }} className={CONTROL_LINK}>
            Go to the students
          </Go>
        </WayCard>
        <ClassCode classId={c.id} />
      </div>
      <Waiting classId={c.id} />
      <LastJoined classId={c.id} />
    </div>
  );
}

/** One of the three ways to join, as equals: its picture, what it is, and what is done with it at the bottom. */
function WayCard({
  icon,
  heading,
  id,
  about,
  children,
}: {
  icon: ReactNode;
  heading: string;
  id: string;
  about: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={`flex flex-col tgap-3 ${CARD}`}>
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className={`${ICON} size-10 rounded-(--mc-radius) bg-selected text-accent`}>
          {icon}
        </span>
        <div className={`leading-snug ${WRAP}`}>
          <h2 id={id} className="m-0 text-(length:--mc-text-lg) leading-snug font-semibold">
            {heading}
          </h2>
          <p className="m-0 mt-0.5 text-muted">{about}</p>
        </div>
      </div>
      <div className="mt-auto flex flex-col tgap-3">{children}</div>
    </section>
  );
}

function ClassCards({ c, onCards }: { c: ClassBody; onCards(cards: PrintedCard[]): void }) {
  const [asking, setAsking] = useState<CardKind | null>(null);
  const action = useAction();
  const { off } = useReadOnly();
  return (
    <WayCard
      icon={<QrCode />}
      heading="QR cards"
      id="cards-heading"
      about="A printed card the student shows to the camera."
    >
      <Button aria-haspopup="dialog" onClick={() => setAsking("shared")} {...off}>
        Cards for shared computers
      </Button>
      <Button aria-haspopup="dialog" onClick={() => setAsking("own")} {...off}>
        Cards for their own devices
      </Button>
      {asking ? (
        <Confirm
          heading="Make new cards?"
          confirm="Make the cards"
          keep="Keep the old ones"
          onClose={() => {
            setAsking(null);
            action.clear();
          }}
          busy={action.busy}
          failure={action.failure}
          onConfirm={() => void action.run(async () => onCards(await makeClassCards(c.id, asking)))}
        >
          <p>
            Every student in {c.name} gets a new card for {asking === "own" ? "their own device" : "shared computers"}.
            Cards of that kind they already have stop working.
          </p>
        </Confirm>
      ) : null}
    </WayCard>
  );
}

function ClassCode({ classId }: { classId: string }) {
  const { data, failure, reload } = useLoad(classId, () => api.classCode(classId));
  const [large, setLarge] = useState(false);
  const action = useAction();
  const { off } = useReadOnly();
  const open = data?.open;
  return (
    <WayCard
      icon={<Hash />}
      heading="Class code"
      id="code-heading"
      about="The student types the code and their name, and you let them in."
    >
      <Problem failure={failure ?? action.failure} />
      <div role="status" className={WRAP}>
        {open ? (
          <div className="rounded-(--mc-radius) bg-selected px-4 py-2.5 text-center leading-snug">
            <b className="block font-mono text-(length:--mc-text-xl) tracking-wider" data-testid="class-code">
              {inHalves(open.code)}
            </b>
            <span className="text-(length:--mc-text-sm)">
              It works until{" "}
              {new Date(open.closesAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}.
            </span>
          </div>
        ) : data ? (
          <p className="m-0 text-muted">No class code is running.</p>
        ) : null}
      </div>
      <div className="flex flex-wrap tgap-2 *:flex-auto">
        {open ? (
          <>
            <Button
              variant="primary"
              icon={<Maximize2 size={18} />}
              aria-haspopup="dialog"
              onClick={() => setLarge(true)}
            >
              Show it large
            </Button>
            <Button
              aria-disabled={action.busy}
              onClick={() =>
                void action.run(async () => {
                  await api.closeClassCode(classId);
                  await reload();
                })
              }
            >
              Stop the code
            </Button>
          </>
        ) : (
          <Button
            variant="primary"
            aria-disabled={action.busy}
            onClick={() =>
              void action.run(async () => {
                await api.openClassCode(classId);
                await reload();
              })
            }
            {...off}
          >
            Start a class code
          </Button>
        )}
      </div>
      {large && open ? (
        <Dialog open size="xl" title="Class code" onClose={() => setLarge(false)}>
          <p className="m-0 flex h-full items-center justify-center text-center font-mono text-[min(14vw,9rem)] leading-tight font-bold tracking-wider">
            {inHalves(open.code)}
          </p>
        </Dialog>
      ) : null}
    </WayCard>
  );
}

function Waiting({ classId }: { classId: string }) {
  type Person = Asking["waiting"][number];
  const [list, setList] = useState<Asking | null>(null);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<Failure | null>(null);
  const [said, setSaid] = useState("");
  const [refused, setRefused] = useState<Failure | null>(null);
  const { off } = useReadOnly();
  const watch = useRef<ReturnType<typeof watchWaitingList> | null>(null);

  // Every few seconds, only while this is on screen.
  useEffect(() => {
    const watching = watchWaitingList(
      classId,
      (now) => {
        setList(now);
        setFailure(null);
      },
      setFailure,
    );
    watch.current = watching;
    return watching.stop;
  }, [classId]);
  const waiting = list?.waiting;
  const students = list?.students ?? [];

  // Not one at a time through useAction: a teacher may press the next person's button before this one is answered.
  const answer = (person: Person, admit: boolean) => {
    const watching = watch.current;
    if (!watching) return;
    setRefused(null);
    const at = waiting?.findIndex((w) => w.id === person.id) ?? 0;
    const next = waiting?.[at + 1] ?? waiting?.[at - 1];
    void watching.answer(person.id, admit, (admit && chosen[person.id]) || undefined).then(
      async (sent) => {
        if (!sent) return;
        setSaid(admit ? `${person.name} is in.` : `${person.name} was not let in.`);
        // A failed look says so itself.
        await watching.look().catch(() => {});
        focusIfLost(`let-in-${next?.id}`, "waiting-heading");
      },
      (caught) => setRefused(failureOf(caught)),
    );
  };

  return (
    <Card
      heading="Waiting to join"
      headingId="waiting-heading"
      actions={
        waiting?.length ? (
          <span className="rounded-full bg-warn-bg px-3 py-1 text-(length:--mc-text-sm) font-semibold tabular-nums">
            {waiting.length === 1 ? "1 person" : `${waiting.length} people`}
          </span>
        ) : null
      }
    >
      <Problem failure={failure ?? refused} />
      {waiting?.length === 0 ? <p className="m-0 text-muted">Nobody is waiting.</p> : null}
      <ul
        className={`mc-rows m-0 w-full list-none p-0 ${waiting?.length ? "" : "hidden"}`}
        aria-label="Waiting to join"
      >
        {waiting?.map((person) => (
          <li
            key={person.id}
            data-anim="collapse"
            className="flex flex-wrap items-center justify-between tgap-x-6 tgap-y-3 py-3"
          >
            <span className="min-w-0 flex-[1_1_12rem]">
              <Person name={person.name}>
                {person.email ? <span className={UNDER_NAME}>{person.email}</span> : null}
              </Person>
            </span>
            {person.studentId ? (
              <span className={`flex-[1_1_14rem] leading-snug text-muted ${WRAP}`}>
                Already a student of yours, asking to join this class too.
              </span>
            ) : (
              <span className="min-w-0 flex-[1_1_14rem]">
                <Select
                  label={`Who is ${person.name}?`}
                  value={chosen[person.id] ?? ""}
                  onChange={(value) => setChosen({ ...chosen, [person.id]: value })}
                  options={[
                    { value: "", label: "A new student" },
                    ...students.map((s) => ({ value: s.id, label: s.name })),
                  ]}
                />
              </span>
            )}
            <span className="flex flex-wrap gap-(--mc-size-gap)">
              <Button
                id={`let-in-${person.id}`}
                variant="primary"
                aria-label={`Let in ${person.name}`}
                onClick={() => answer(person, true)}
                {...off}
              >
                Let in
              </Button>
              <Button
                variant="quiet"
                aria-label={`Not this class: ${person.name}`}
                onClick={() => answer(person, false)}
                {...off}
              >
                Not this class
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {/* Under the list: above it, its coming in would move the next button from under the pointer. */}
      <Said>{said}</Said>
    </Card>
  );
}

function LastJoined({ classId }: { classId: string }) {
  const { data, failure, reload } = useLoad(classId, () => api.joins(classId));
  const [said, setSaid] = useState("");
  const action = useAction();
  return (
    <Card
      heading="When each student last joined"
      headingId="joins-heading"
      actions={
        <Button variant="quiet" icon={<RefreshCw size={18} />} onClick={() => void reload()}>
          Look again
        </Button>
      }
    >
      <Problem failure={failure ?? action.failure} />
      <Said>{said}</Said>
      {data && data.joins.length === 0 ? <p className="m-0 text-muted">No students yet.</p> : null}
      <ul
        className={`mc-rows m-0 w-full list-none p-0 ${data?.joins.length ? "" : "hidden"}`}
        aria-label="When each student last joined"
      >
        {data?.joins.map((student) => (
          <li
            key={student.studentId}
            className="flex flex-wrap items-center justify-between tgap-x-4 tgap-y-1 py-1.5 leading-snug"
          >
            <b className={`flex-[1_1_10rem] font-semibold ${WRAP}`}>{student.name}</b>
            <span className={`flex-[2_1_14rem] text-muted ${WRAP}`}>
              {student.joinedAt && student.way ? `${dayOf(student.joinedAt)}, ${WAYS[student.way]}` : "Not yet"}
            </span>
            <Button
              variant="quiet"
              aria-label={`Sign out everywhere: ${student.name}`}
              aria-disabled={action.busy}
              onClick={() =>
                void action.run(async () => {
                  await api.signOutStudent(student.studentId);
                  setSaid(`${student.name} is signed out on every device.`);
                })
              }
            >
              Sign out everywhere
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
