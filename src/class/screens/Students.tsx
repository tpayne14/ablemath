/** A class's students: the list, and what can be done with one. */
import {
  Download,
  LogOut,
  MoreHorizontal,
  Pencil,
  Plus,
  QrCode,
  SlidersHorizontal,
  Trash2,
  Unlink,
  UserPlus,
  Users,
} from "lucide-react";
import { useState, type FormEvent, type ReactNode, type RefObject } from "react";
import type { ClassBody, StudentBody } from "../../../shared/classes";
import { checkName } from "../../../shared/roster";
import { Button, Dialog, Menu, type MenuItem } from "../../ui/base";
import { ApiFailure } from "../logic/api";
import { save } from "../logic/changes";
import { api } from "../logic/endpoints";
import type { PrintedCard } from "../logic/joining";
import { caseManages, may, onlyAdmin } from "../logic/permissions";
import { NEEDS_SCHOOL } from "./planWords";
import { CardSheet } from "./CardSheet";
import { DownloadRecord } from "./keeping/Download";
import { useReadOnly } from "./keeping/useReadOnly";
import { JoinWays } from "./JoinWays";
import { Supports } from "./assignments/Supports";
import { Hint } from "./goals/fields";
import { useAction, useLoad } from "./hooks";
import { Person, PERSON_ROW, UNDER_NAME } from "./Person";
import { Banner, Confirm, Empty, Go, LIST, Loading, NameField, PRIMARY_LINK, Problem, Said, WRAP } from "./ui";
import { focusHeading } from "./focus";
import { NAME_PROBLEMS, sentence } from "./words";

type Asking = {
  what: "join" | "rename" | "supports" | "helpers" | "record" | "unlink" | "take-out" | "delete";
  student: StudentBody;
};

const ACTIONS: readonly { what: Asking["what"]; words: string; icon: ReactNode }[] = [
  { what: "join", words: "Cards and code", icon: <QrCode /> },
  { what: "supports", words: "Supports", icon: <SlidersHorizontal /> },
  { what: "helpers", words: "Case managers", icon: <Users /> },
  { what: "record", words: "Download their record", icon: <Download /> },
  { what: "rename", words: "Rename", icon: <Pencil /> },
  { what: "unlink", words: "Unlink Google account", icon: <Unlink /> },
  { what: "take-out", words: "Take out of this class", icon: <LogOut /> },
  { what: "delete", words: "Delete the student", icon: <Trash2 /> },
];

export function Students({ c, userId, own = false }: { c: ClassBody; userId: string; own?: boolean }) {
  const { data, failure, reload } = useLoad(c.id, () => api.students(c.id));
  const [asking, setAsking] = useState<Asking | null>(null);
  const [said, setSaid] = useState("");
  const action = useAction();
  const allowed = may(c);
  const { ro, off } = useReadOnly();
  const reaches = caseManages(c) || onlyAdmin(c);
  const [sheet, setSheet] = useState<PrintedCard[] | null>(null);

  const close = () => {
    setAsking(null);
    action.clear();
  };
  /** After someone is gone from the list, focus has nowhere to go back to: the heading gets it. */
  const gone = async (words: string) => {
    close();
    setSaid(words);
    await reload();
    focusHeading();
  };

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
  const actionsFor = (student: StudentBody): MenuItem[] =>
    ACTIONS
      // An ended class: only the download is left. Unlinking is for a student who has an email. A case manager changes
      // supports, an admin reads them and says who the case managers are.
      .filter(({ what }) => !caseManages(c) || what === "supports" || what === "record")
      .filter(({ what }) => !onlyAdmin(c) || what === "supports" || what === "helpers" || what === "record")
      .filter(({ what }) => reaches || allowed.change || what === "record")
      .filter(({ what }) => what !== "helpers" || !own)
      .filter(({ what }) => what !== "unlink" || student.email)
      .map(({ what, words, icon }) => ({
        label: what === "unlink" && !student.signsIn ? "Remove school email" : words,
        icon,
        disabled: what === "rename" && ro,
        onSelect: () => setAsking({ what, student }),
      }));
  const count = data?.students.length ?? 0;
  return (
    <div className="flex flex-col tgap-3">
      <div
        className={`flex min-h-(--mc-size-target) flex-wrap items-center justify-between tgap-x-4 tgap-y-2 ${count || allowed.change ? "" : "hidden"}`}
      >
        <p className="m-0 font-medium text-muted">{count ? (count === 1 ? "1 student" : `${count} students`) : ""}</p>
        {allowed.change ? (
          ro ? (
            <Button variant="primary" icon={<Plus size={20} />} {...off}>
              Add students
            </Button>
          ) : (
            <Go to={{ name: "add-students", classId: c.id }} className={PRIMARY_LINK}>
              <Plus size={20} aria-hidden="true" />
              Add students
            </Go>
          )
        ) : null}
      </div>
      <Said>{said}</Said>
      <Problem failure={failure} onRetry={() => void reload()} />
      {!data && !failure ? <Loading /> : null}
      {data && count === 0 ? (
        <Empty icon={<UserPlus />}>
          <p className="m-0 font-semibold">{allowed.change ? "No students yet." : "No students in this class."}</p>
          {allowed.change ? (
            <p className="m-0 mt-1 text-muted">Type or paste their names. A first name and last initial is enough.</p>
          ) : null}
        </Empty>
      ) : null}
      <ul
        className={`m-0 grid list-none tgap-2 p-0 sm:grid-cols-2 lg:grid-cols-3 ${count ? "" : "hidden"}`}
        aria-label="Students"
      >
        {data?.students.map((student) => (
          <li key={student.id} className={PERSON_ROW}>
            <Person name={student.name}>
              <SignsIn student={student} />
            </Person>
            {allowed.manage || reaches ? (
              <Menu
                variant="quiet"
                align="end"
                iconOnly
                icon={<MoreHorizontal size={20} />}
                aria-label={`Actions for ${student.name}`}
                items={actionsFor(student)}
              />
            ) : null}
          </li>
        ))}
      </ul>
      {own && allowed.change && count ? (
        <div className="mt-1 flex flex-wrap items-center tgap-x-2 text-(length:--mc-text-sm)">
          <p className={`m-0 text-muted ${WRAP}`}>{NEEDS_SCHOOL}</p>
          <Go to={{ name: "plans" }}>See plans</Go>
        </div>
      ) : null}

      {asking?.what === "record" ? (
        <DownloadRecord c={c} userId={userId} student={asking.student} onClose={close} />
      ) : null}
      {asking?.what === "supports" ? (
        <Supports student={asking.student} userId={userId} onClose={close} readOnly={onlyAdmin(c)} />
      ) : null}
      {asking?.what === "join" ? (
        <JoinWays
          classId={c.id}
          student={asking.student}

          onClose={close}
          onCard={(card) => {
            close();
            setSheet([card]);
          }}
        />
      ) : null}
      {asking?.what === "rename" ? (
        <Rename
          student={asking.student}
          classId={c.id}

          onClose={close}
          onSaved={async (name) => {
            close();
            setSaid(sentence(`Renamed to ${name}`));
            await reload();
          }}
          onReload={reload}
        />
      ) : null}
      {asking?.what === "helpers" ? <CaseManagers student={asking.student} onClose={close} /> : null}
      {asking?.what === "unlink" ? (
        <Confirm
          heading={asking.student.signsIn ? "Unlink this Google account?" : "Remove this school email?"}
          confirm={asking.student.signsIn ? "Unlink" : "Remove"}
          keep={asking.student.signsIn ? "Keep it linked" : "Keep it"}

          onClose={close}
          busy={action.busy}
          failure={action.failure}
          onConfirm={() =>
            void action.run(async () => {
              await api.unlinkStudent(asking.student.id);
              const { name, signsIn } = asking.student;
              close();
              setSaid(signsIn ? `${name}'s Google account is unlinked.` : `${name}'s school email is removed.`);
              await reload();
              focusHeading();
            })
          }
        >
          <p>
            {asking.student.name} {asking.student.signsIn ? "can no longer" : "won't be able to"} sign in with{" "}
            {asking.student.email}. Their work stays, and they can still use a card or a code to join.
          </p>
          <Hint context={{ kind: "mode", mode: "unlink" }} />
        </Confirm>
      ) : null}
      {asking?.what === "take-out" ? (
        <Confirm
          heading="Take this student out of the class?"
          confirm="Take out"
          keep="Keep them"

          onClose={close}
          busy={action.busy}
          failure={action.failure}
          onConfirm={() =>
            void action.run(async () => {
              await api.takeOut(c.id, asking.student.id);
              await gone(`${asking.student.name} is no longer in this class.`);
            })
          }
        >
          <p>
            {asking.student.name} leaves {c.name}. Their other classes aren't touched. If this is their only class,
            delete them instead.
          </p>
        </Confirm>
      ) : null}
      {asking?.what === "delete" ? (
        <Confirm
          heading="Delete this student?"
          confirm="Delete the student"
          keep="Keep them"

          onClose={close}
          busy={action.busy}
          failure={action.failure}
          onConfirm={() =>
            void action.run(async () => {
              await api.deleteStudent(asking.student.id);
              await gone(`${asking.student.name} has been deleted.`);
            })
          }
        >
          <p>
            This deletes everything about {asking.student.name}, in every class: their card and code, their class work,
            supports, goals and reports. It can't be undone.
          </p>
        </Confirm>
      ) : null}
    </div>
  );
}

/** How a student signs in with a school account, in words, under their name. Staff of the class only are told. */
function SignsIn({ student }: { student: StudentBody }) {
  if (!student.email) return null;
  return (
    <span className={UNDER_NAME}>
      {student.signsIn ? "Signs in with Google: " : "School email (not signed in yet): "}
      {student.email}
    </span>
  );
}

function Rename({
  student,
  classId,
  onClose,
  onSaved,
  onReload,
}: {
  student: StudentBody;
  classId: string;
  onClose(): void;
  onSaved(name: string): void;
  onReload(): Promise<unknown>;
}) {
  const [name, setName] = useState(student.name);
  const [version, setVersion] = useState(student.version);
  const [error, setError] = useState("");
  const action = useAction();
  const { off } = useReadOnly();

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    const checked = checkName(name);
    if ("problem" in checked) return setError(`The name ${NAME_PROBLEMS[checked.problem]}.`);
    setError("");
    await action.run(async () => {
      const outcome = await save(
        () => api.renameStudent(student.id, checked.name, version),
        async () => (await api.students(classId)).students.find((s) => s.id === student.id) ?? null,
      );
      if (outcome.kind === "saved") onSaved(outcome.value.name);
      else if (outcome.kind === "failed") throw new ApiFailure(outcome.failure);
      else if (outcome.now) {
        setVersion(outcome.now.version);
        setError(
          `${sentence(`Someone else changed this name. It is now ${outcome.now.name}`)} Save again to use yours.`,
        );
        await onReload();
      } else {
        await onReload();
        throw new ApiFailure("not_found");
      }
    });
  };

  return (
    <Dialog
      open
      title="Rename"
      onClose={onClose}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" aria-disabled={action.busy} onClick={() => void submit()} {...off}>
            Save
          </Button>
        </>
      }
    >
      <form noValidate onSubmit={(e) => void submit(e)}>
        <NameField
          label="Name"
          hint="A first name and last initial is enough."
          value={name}
          error={error}
          maxLength={80}
          onChange={setName}
        />
      </form>
      <Problem failure={action.failure} />
    </Dialog>
  );
}

/** Who else in the school sees this student, and only this student. */
export function CaseManagers({
  student,
  returnFocus,
  onClose,
}: {
  student: Pick<StudentBody, "id" | "name">;
  returnFocus?: RefObject<HTMLElement | null>;
  onClose(): void;
}) {
  const { data, failure, reload } = useLoad(student.id, () => api.caseManagers(student.id));
  const [email, setEmail] = useState("");
  const [said, setSaid] = useState("");
  const action = useAction();
  const { off } = useReadOnly();

  const add = async (event: FormEvent) => {
    event.preventDefault();
    setSaid("");
    await action.run(async () => {
      await api.addCaseManager(student.id, email.trim().toLowerCase());
      setEmail("");
      setSaid("Added.");
      await reload();
    });
  };

  return (
    <Dialog open title={`Case managers for ${student.name}`} returnFocus={returnFocus} onClose={onClose}>
      <div className="flex flex-col tgap-4">
        <p className="m-0">A case manager sees the students on their caseload, in every class of theirs.</p>
        <Problem failure={failure} onRetry={() => void reload()} />
        {data && data.caseManagers.length === 0 ? <p className="m-0 text-muted">None yet.</p> : null}
        <ul className={`${LIST} w-full ${data?.caseManagers.length ? "" : "hidden"}`} aria-label="Case managers">
          {data?.caseManagers.map((person) => (
            <li key={person.userId} className={PERSON_ROW}>
              <Person name={person.name}>
                <span className={UNDER_NAME}>{person.email}</span>
              </Person>
              <Button
                variant="quiet"
                aria-label={`Remove ${person.name}`}
                aria-disabled={action.busy}
                onClick={() =>
                  void action.run(async () => {
                    await api.removeCaseManager(student.id, person.userId);
                    setSaid(`${person.name} is removed.`);
                    await reload();
                  })
                }
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
        <Said>{said}</Said>
        <form noValidate className="flex flex-wrap items-end tgap-2" onSubmit={(e) => void add(e)}>
          <div className="min-w-0 flex-[1_1_14rem]">
            <NameField
              label="Their email address"
              hint="Someone already in your school."
              inputMode="email"
              maxLength={320}
              value={email}
              onChange={setEmail}
            />
          </div>
          <Button type="submit" variant="primary" aria-disabled={action.busy || !email.trim()} {...off}>
            Add
          </Button>
        </form>
        {action.failure === "not_found" ? (
          <Banner tone="problem" role="alert">
            Nobody in your school has that address. They need to be invited and sign in first.
          </Banner>
        ) : (
          <Problem failure={action.failure} />
        )}
      </div>
    </Dialog>
  );
}
