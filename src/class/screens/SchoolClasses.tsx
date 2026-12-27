/**
 * A school admin's list of the school's classes: names, whether they have ended, and who teaches and helps. No students
 * and no work. The admin can make someone of the school a class's teacher or co-teacher, or take staff off it.
 */
import { useState, type FormEvent } from "react";
import type { SchoolClassBody, StaffBody } from "../../../shared/classes";
import { Button, Dialog } from "../../ui/base";
import { api } from "../logic/endpoints";
import { focusHeading } from "./focus";
import { Hint } from "./goals/fields";
import { useAction, useLoad } from "./hooks";
import { Confirm, LIST, Problem, ROW, Select, STACK, WRAP } from "./ui";
import { ROLES } from "./words";

interface Person {
  userId: string;
  name: string;
  email: string;
}

export function SchoolClasses({
  organizationId,
  me,
  people,
  licensed,
  onChanged,
}: {
  organizationId: string;
  /** The signed-in admin's id. */
  me: string;
  /** The school's members, to choose from. */
  people: readonly Person[];
  /** Without a live license nothing can be added; staff can still be removed. */
  licensed: boolean;
  onChanged(): void;
}) {
  const { data, failure, reload } = useLoad(organizationId, () => api.schoolClasses(organizationId));
  const [adding, setAdding] = useState<SchoolClassBody | null>(null);
  const [removing, setRemoving] = useState<{ c: SchoolClassBody; person: StaffBody } | null>(null);
  const [said, setSaid] = useState("");
  const action = useAction();

  const changed = async (words: string) => {
    setSaid(words);
    await reload();
    onChanged();
  };

  return (
    <section aria-labelledby="classes-heading" className={STACK}>
      <h2 id="classes-heading" className="m-0 text-(length:--mc-text-lg)">
        Classes
      </h2>
      <p className="m-0">
        Who teaches and helps in each class. You don't see its students or their work. If a teacher has left, add
        another teacher first, then remove the one who left.
      </p>
      {licensed ? null : (
        <p id="no-license-classes" className="m-0 rounded-(--mc-radius) bg-warn-bg p-3">
          There is no live license, so nobody can be added to a class.
        </p>
      )}
      <p role="status" className="m-0 font-bold">
        {said}
      </p>
      <Problem failure={failure} onRetry={() => void reload()} />
      {data && data.classes.length === 0 ? <p className="m-0">No classes yet.</p> : null}
      <ul className={`${LIST} w-full`} aria-label="The school's classes">
        {data?.classes.map((c) => (
          <li key={c.id} className="flex flex-col items-start gap-2">
            <h3 className={`m-0 text-(length:--mc-text-base) ${WRAP}`}>
              {c.name}
              {c.ended ? " (ended)" : ""}
            </h3>
            {c.staff.some((p) => p.role !== "aide") ? null : <p className="m-0 font-bold">No teacher</p>}
            <ul className={`${LIST} w-full`} aria-label={`Staff of ${c.name}`}>
              {c.staff.map((person) => (
                <li key={person.userId} className={ROW}>
                  <span className={WRAP}>
                    <b>{person.name}</b>
                    <br />
                    {person.email}
                    <br />
                    {ROLES[person.role]}
                  </span>
                  <Button
                    aria-label={`Remove ${person.name} from ${c.name}`}
                    aria-haspopup="dialog"
                    onClick={() => setRemoving({ c, person })}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
            <Button
              aria-label={`Add a teacher to ${c.name}`}
              aria-haspopup="dialog"
              onClick={() => licensed && setAdding(c)}
              {...(!licensed && { "aria-disabled": true, "aria-describedby": "no-license-classes" })}
            >
              Add a teacher
            </Button>
          </li>
        ))}
      </ul>
      <Hint context={{ kind: "mode", mode: "schoolClasses" }} />
      {adding ? (
        <AddTeacher
          c={adding}
          me={me}
          people={people}
          onClose={() => setAdding(null)}
          onAdded={async (name) => {
            setAdding(null);
            await changed(`${name} is now on the staff of ${adding.name}.`);
          }}
        />
      ) : null}
      {removing ? (
        <Confirm
          heading="Remove this person from the class?"
          confirm="Remove"
          keep="Keep them"
          onClose={() => {
            setRemoving(null);
            action.clear();
          }}
          busy={action.busy}
          failure={action.failure}
          onConfirm={() =>
            void action.run(async () => {
              await api.unassignStaff(removing.c.id, removing.person.userId);
              setRemoving(null);
              await changed(`${removing.person.name} is no longer on the staff of ${removing.c.name}.`);
              focusHeading();
            })
          }
        >
          <p>
            {removing.person.name} can no longer see {removing.c.name} or its students' work. Their account stays. This
            is written in the access log.
          </p>
        </Confirm>
      ) : null}
    </section>
  );
}

function AddTeacher({
  c,
  me,
  people,
  onClose,
  onAdded,
}: {
  c: SchoolClassBody;
  me: string;
  people: readonly Person[];
  onClose(): void;
  onAdded(name: string): void;
}) {
  const [userId, setUserId] = useState("");
  const [role, setRole] = useState<"teacher" | "co-teacher">("teacher");
  const action = useAction();
  const chosen = people.find((p) => p.userId === userId);

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!chosen) return;
    await action.run(async () => {
      await api.assignStaff(c.id, chosen.userId, role);
      onAdded(chosen.name);
    });
  };

  return (
    <Dialog
      open
      title="Add a teacher"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" aria-disabled={action.busy || !chosen} onClick={() => void submit()}>
            Add
          </Button>
        </>
      }
    >
      <form noValidate className={STACK} onSubmit={(e) => void submit(e)}>
        <p className={`m-0 ${WRAP}`}>
          To <b>{c.name}</b>
        </p>
        <Select
          label="Who"
          value={userId}
          onChange={setUserId}
          options={[
            { value: "", label: "Choose a person" },
            ...people.map((p) => ({
              value: p.userId,
              label: `${p.name} (${p.email})${p.userId === me ? ", you" : ""}`,
            })),
          ]}
        />
        <Select
          label="What they do"
          value={role}
          onChange={(value) => setRole(value as "teacher" | "co-teacher")}
          options={[
            { value: "teacher", label: "Teacher" },
            { value: "co-teacher", label: "Co-teacher" },
          ]}
        />
        <p className={`m-0 ${WRAP}`}>
          {userId === me ? "You" : "They"} will see this class's students and their work, and can change the class. The
          access log records that you added {userId === me ? "yourself" : "them"}, and the class's teachers can read it.
        </p>
      </form>
      <Problem failure={action.failure} />
    </Dialog>
  );
}
