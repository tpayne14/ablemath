/** Who teaches and helps in a class. */
import { useState, type FormEvent } from "react";
import type { MeBody } from "../../../shared/auth";
import type { ClassBody, StaffBody } from "../../../shared/classes";
import { Button, Dialog } from "../../ui/base";
import { api } from "../logic/endpoints";
import { may } from "../logic/permissions";
import { NEEDS_SCHOOL } from "./planWords";
import { Requests } from "./Requests";
import { useAction, useLoad } from "./hooks";
import { useReadOnly } from "./keeping/useReadOnly";
import { Confirm, Go, LINK, LIST, Problem, ROW, STACK, WRAP, NameField } from "./ui";
import { focusHeading } from "./focus";
import { ROLES } from "./words";

export function People({ c, school }: { c: ClassBody; school: MeBody["organizations"][number] | undefined }) {
  const allowed = may(c);
  const own = school?.kind === "individual";
  const { off } = useReadOnly();
  const { data, failure, reload } = useLoad(c.id, async () => (allowed.see ? api.staff(c.id) : { staff: [] }));
  // Requests for this class's students; only staff of a school's or district's class are asked.
  const requests = useLoad(`${c.id}:requests`, async () => {
    if (own || !allowed.manage) return [];
    const [{ toAnswer }, { students }] = await Promise.all([api.caseload(), api.students(c.id)]);
    const here = new Set(students.map((s) => s.id));
    return toAnswer.filter((r) => here.has(r.studentId));
  });
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<StaffBody | null>(null);
  const [said, setSaid] = useState("");
  const action = useAction();

  if (!allowed.see) return <p>Only teachers, co-teachers and admins see who else is in the class.</p>;
  return (
    <div className="flex flex-col gap-3">
      {own ? (
        <p className="m-0">
          {NEEDS_SCHOOL}{" "}
          <Go to={{ name: "plans" }} className={LINK}>
            See plans
          </Go>
        </p>
      ) : (
        <p className="m-0">
          A co-teacher can do everything the teacher does. A case manager sees the students on their caseload, in every
          class: add one from a student's menu.
        </p>
      )}
      {allowed.change && !own ? (
        <p className="m-0">
          <Button variant="primary" aria-haspopup="dialog" onClick={() => setAdding(true)} {...off}>
            Add a co-teacher
          </Button>
        </p>
      ) : null}
      <p role="status" className="m-0 font-bold">
        {said}
      </p>
      <Problem failure={failure} onRetry={() => void reload()} />
      {requests.data ? <Requests requests={requests.data} onAnswered={requests.reload} /> : null}
      <ul className={LIST} aria-label="Teachers and helpers">
        {data?.staff.map((person) => (
          <li key={person.userId} className={ROW}>
            <span className={WRAP}>
              <b>{person.name}</b>
              <br />
              {person.email}
              <br />
              {ROLES[person.role]}
            </span>
            {allowed.manage ? (
              <Button aria-label={`Remove ${person.name}`} aria-haspopup="dialog" onClick={() => setRemoving(person)}>
                Remove
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {adding ? (
        <AddPerson
          c={c}
          onClose={() => setAdding(false)}
          onAdded={async () => {
            setAdding(false);
            setSaid("Added.");
            await reload();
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
              await api.removeStaff(c.id, removing.userId);
              setRemoving(null);
              setSaid(`${removing.name} is no longer in this class.`);
              await reload();
              focusHeading();
            })
          }
        >
          <p>
            {removing.name} can no longer see {c.name} or its students' work. Their account stays.
          </p>
        </Confirm>
      ) : null}
    </div>
  );
}

function AddPerson({ c, onClose, onAdded }: { c: ClassBody; onClose(): void; onAdded(): void }) {
  const [email, setEmail] = useState("");
  const action = useAction();

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!email.trim()) return;
    await action.run(async () => {
      await api.addStaff(c.id, email.trim().toLowerCase(), "co-teacher");
      onAdded();
    });
  };

  return (
    <Dialog
      open
      title="Add a co-teacher"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" aria-disabled={action.busy || !email.trim()} onClick={() => void submit()}>
            Add
          </Button>
        </>
      }
    >
      <form noValidate className={STACK} onSubmit={(e) => void submit(e)}>
        <NameField
          label="Their email address"
          hint="Someone already in your school."
          inputMode="email"
          maxLength={320}
          value={email}
          onChange={setEmail}
        />
      </form>
      {action.failure === "not_found" ? (
        <p role="alert" className="rounded-(--mc-radius) bg-warn-bg p-3">
          Nobody in your school has that address. They need to be invited and sign in first.
        </p>
      ) : (
        <Problem failure={action.failure} />
      )}
    </Dialog>
  );
}
