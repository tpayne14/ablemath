/** Who teaches and helps in a class. */
import { Plus } from "lucide-react";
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
import { Person, PERSON_ROW, UNDER_NAME } from "./Person";
import { Banner, Confirm, Go, Loading, NameField, Problem, Said, WRAP } from "./ui";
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

  if (!allowed.see)
    return <Banner tone="info">Only teachers, co-teachers and admins see who else is in the class.</Banner>;
  return (
    <div className="flex flex-col tgap-3">
      <div className="flex flex-wrap items-center justify-between tgap-x-6 tgap-y-3">
        <p className={`m-0 flex-[1_1_20rem] leading-snug text-muted ${WRAP}`}>
          {own
            ? NEEDS_SCHOOL
            : "A co-teacher can do everything the teacher does. A case manager sees the students on their caseload, in every class: add one from a student's menu."}
        </p>
        {own ? <Go to={{ name: "plans" }}>See plans</Go> : null}
        {allowed.change && !own ? (
          <Button
            variant="primary"
            icon={<Plus size={20} />}
            aria-haspopup="dialog"
            onClick={() => setAdding(true)}
            {...off}
          >
            Add a co-teacher
          </Button>
        ) : null}
      </div>
      <Said>{said}</Said>
      <Problem failure={failure} onRetry={() => void reload()} />
      {requests.data ? <Requests requests={requests.data} onAnswered={requests.reload} /> : null}
      {!data && !failure ? <Loading rows={2} /> : null}
      <ul className="m-0 grid list-none tgap-2 p-0 md:grid-cols-2" aria-label="Teachers and helpers">
        {data?.staff.map((person) => (
          <li key={person.userId} className={`${PERSON_ROW} flex-wrap`}>
            <span className="min-w-0 flex-[1_1_11rem]">
              <Person name={person.name}>
                <span className={UNDER_NAME}>{ROLES[person.role]}</span>
                <span className={UNDER_NAME}>{person.email}</span>
              </Person>
            </span>
            {allowed.manage ? (
              <Button
                variant="quiet"
                className="shrink-0"
                aria-label={`Remove ${person.name}`}
                aria-haspopup="dialog"
                onClick={() => setRemoving(person)}
              >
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
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" aria-disabled={action.busy || !email.trim()} onClick={() => void submit()}>
            Add
          </Button>
        </>
      }
    >
      <form noValidate className="mb-3" onSubmit={(e) => void submit(e)}>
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
        <Banner tone="problem" role="alert">
          Nobody in your school has that address. They need to be invited and sign in first.
        </Banner>
      ) : (
        <Problem failure={action.failure} />
      )}
    </Dialog>
  );
}
