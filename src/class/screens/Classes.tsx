/** The list of classes, and making one. */
import { useState, type FormEvent } from "react";
import type { MeBody } from "../../../shared/auth";
import type { ClassBody } from "../../../shared/classes";
import { Button, Field } from "../../ui/base";
import { checkForm, emptyForm, formOf, type ClassForm, type FormProblem } from "../logic/classForm";
import { api } from "../logic/endpoints";
import { classesImIn, studentOnly } from "../logic/account";
import { keep, keptDraft, makeClass, placesForClasses } from "../logic/newClass";
import { mayStartTeaching, startsTrial } from "../logic/tiers";
import { refreshMe, useSession } from "../logic/session";
import { TierNotice } from "./TierNotice";
import { isOpen } from "../logic/permissions";
import { inDemo, navigate } from "../logic/router";
import type { Failure } from "../logic/api";
import { Hint } from "./goals/fields";
import { useLoad } from "./hooks";
import { YearEndWarning } from "./keeping/Warning";
import {
  CHECK,
  CHECKBOX,
  Go,
  LINK,
  LIST,
  NameField,
  PRIMARY_LINK,
  Problem,
  ROW,
  Screen,
  Select,
  STACK,
  WRAP,
} from "./ui";
import { day, ROLES } from "./words";

function when(c: ClassBody): string {
  if (!isOpen(c)) return "Ended";
  if (c.startsOn && c.endsOn) return `${day(c.startsOn)} to ${day(c.endsOn)}`;
  return c.endsOn ? `Until ${day(c.endsOn)}` : "";
}

export function Classes({ me }: { me: MeBody }) {
  // An account that only studies teaches nothing, and is shown nothing of a teacher's.
  const student = studentOnly(me);
  const { data, failure, reload } = useLoad(
    "classes",
    student ? () => Promise.resolve({ classes: [] as ClassBody[] }) : api.classes,
  );
  const several = me.organizations.length > 1;
  const imIn = classesImIn(me);
  const none = !imIn.length && (student || data?.classes.length === 0);
  return (
    <Screen heading="Your classes">
      <YearEndWarning me={me} />
      <TierNotice me={me} />
      <Problem failure={failure} onRetry={() => void reload()} />
      {imIn.length || !none ? <Hint context={{ kind: "mode", mode: "myClasses" }} /> : null}
      {student ? null : (
        <section aria-labelledby="teach-heading" className={`${STACK} items-stretch!`}>
          <h2 id="teach-heading" className="m-0 text-(length:--mc-text-lg)">
            Classes I teach
          </h2>
          {placesForClasses(me).length ? (
            <p className="m-0">
              <Go to={{ name: "new-class" }} className={PRIMARY_LINK}>
                New class
              </Go>
            </p>
          ) : null}
          {data && data.classes.length === 0 ? <p className="m-0">No classes yet.</p> : null}
          <ul className={LIST} aria-labelledby="teach-heading">
            {data?.classes.map((c) => (
              <li key={c.id} className={ROW}>
                <Go to={{ name: "students", classId: c.id }}>{c.name}</Go>
                <span className={`text-muted ${WRAP}`}>
                  {[
                    c.role ? ROLES[c.role] : c.as === "admin" ? "Admin" : "Case manager",
                    several ? me.organizations.find((o) => o.id === c.organizationId)?.name : "",
                    when(c),
                  ]
                    .filter(Boolean)
                    .join(". ")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {imIn.length ? (
        <section aria-labelledby="in-heading" className={`${STACK} items-stretch!`}>
          <h2 id="in-heading" className="m-0 text-(length:--mc-text-lg)">
            Classes I'm in
          </h2>
          <ul className={LIST} aria-labelledby="in-heading">
            {imIn.map((c) => (
              <li key={`${c.studentId}:${c.id}`} className={ROW}>
                {/* A whole page load, so nothing of another class stays in memory. */}
                <a href={`${inDemo() ? "/class/demo" : "/class"}/as/${c.studentId}`} className={LINK}>
                  {c.name}
                </a>
                <span className={`text-muted ${WRAP}`}>{c.school}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {student && mayStartTeaching(me) ? (
        <section aria-labelledby="start-heading" className={STACK}>
          <h2 id="start-heading" className="m-0 text-(length:--mc-text-lg)">
            Teach with AbleMath
          </h2>
          {me.trial?.used ? (
            <Go to={{ name: "plans" }} className={PRIMARY_LINK}>
              See plans
            </Go>
          ) : (
            <Go to={{ name: "new-class" }} className={PRIMARY_LINK}>
              Start a free 30-day trial
            </Go>
          )}
          <p className={`m-0 ${WRAP}`}>Make real classes. No card needed.</p>
        </section>
      ) : null}
      {none ? (
        <p className="m-0">
          To join a class, get a class code from your teacher and type it at{" "}
          <a href="/join" className={LINK}>
            Join your class
          </a>
        </p>
      ) : null}
    </Screen>
  );
}

const FORM_PROBLEMS: Record<FormProblem, { field: "name" | "endsOn"; words: string }> = {
  "no-name": { field: "name", words: "Type a name for the class." },
  "name-too-long": { field: "name", words: "Use a shorter name (up to 200 characters)." },
  "dates-backwards": { field: "endsOn", words: "The last day is before the first day. Change one of them." },
};

/** The name and dates, shared by making a class and changing one. */
export function ClassFields({
  form,
  onChange,
  problem,
}: {
  form: ClassForm;
  onChange(form: ClassForm): void;
  problem: FormProblem | null;
}) {
  const error = (field: "name" | "endsOn") =>
    problem && FORM_PROBLEMS[problem].field === field ? FORM_PROBLEMS[problem].words : "";
  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      <NameField
        label="Class name"
        value={form.name}
        maxLength={200}
        error={error("name")}
        onChange={(name) => onChange({ ...form, name })}
      />
      <Field
        label="First day (optional)"
        type="date"
        value={form.startsOn}
        onChange={(e) => onChange({ ...form, startsOn: e.target.value })}
      />
      <Field
        label="Last day (optional)"
        type="date"
        value={form.endsOn}
        error={error("endsOn")}
        onChange={(e) => onChange({ ...form, endsOn: e.target.value })}
      />
    </div>
  );
}

export function NewClass({ me }: { me: MeBody }) {
  const places = placesForClasses(me);
  const [organizationId, setOrganizationId] = useState(keptDraft()?.organizationId ?? places[0]?.id ?? "");
  const [form, setForm] = useState<ClassForm>(() => {
    const draft = keptDraft();
    return draft ? formOf(draft) : emptyForm;
  });
  const [problem, setProblem] = useState<FormProblem | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const [adult, setAdult] = useState(keptDraft()?.confirmAdult ?? false);
  /** The server asked for the statement, though `me` didn't say the trial would start. */
  const [asked, setAsked] = useState(false);
  const [needsAdult, setNeedsAdult] = useState(false);
  const trial = asked || startsTrial(me, organizationId);
  const ownOnly = !places.length && me.user.age13 === true;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const checked = checkForm(form);
    if ("problem" in checked) return setProblem(checked.problem);
    setProblem(null);
    setFailure(null);
    if (trial && !adult) return setNeedsAdult(true);
    setBusy(true);
    const draft = { organizationId, ...checked.details, ...(trial && { confirmAdult: true }) };
    const made = await makeClass(draft);
    if (made.kind === "made") {
      // The trial that may have just started, and a space that may be new.
      await refreshMe();
      navigate({ name: "students", classId: made.value.id });
    } else if (made.kind === "needs-approval") {
      // A new teacher's own space exists only now.
      await refreshMe();
      const now = useSession.getState().session;
      const own =
        organizationId ||
        (now.status === "signed-in"
          ? now.me.organizations.find((o) => o.kind === "individual" && o.admin)?.id
          : undefined);
      if (own) {
        keep({ ...draft, organizationId: own });
        navigate({ name: "approval", organizationId: own });
      } else setFailure("bad_response");
    } else if (made.kind === "confirm-adult") {
      setAsked(true);
      setNeedsAdult(true);
    } else setFailure(made.failure);
    setBusy(false);
  };

  if (!places.length && !ownOnly) {
    return (
      <Screen heading="New class">
        <p>You can't make classes. Ask your school's admin.</p>
      </Screen>
    );
  }
  return (
    <Screen heading="New class">
      {/* The page's policy blocks form submission; this is handled here. */}
      <form noValidate className={STACK} onSubmit={(e) => void submit(e)}>
        {places.length > 1 ? (
          <Select
            label="School"
            value={organizationId}
            onChange={setOrganizationId}
            options={places.map((o) => ({
              value: o.id,
              label: o.kind === "individual" ? "My own classes" : o.name,
            }))}
          />
        ) : null}
        <ClassFields form={form} onChange={setForm} problem={problem} />
        {trial ? (
          <>
            <p className={`m-0 ${WRAP}`}>Your free 30-day trial starts when you make this class. No card is needed.</p>
            <label className={CHECK}>
              <input
                type="checkbox"
                className={CHECKBOX}
                checked={adult}
                aria-describedby={needsAdult && !adult ? "adult-first" : undefined}
                onChange={(e) => setAdult(e.target.checked)}
              />
              <span>I'm a teacher or tutor, 18 or older</span>
            </label>
            {needsAdult && !adult ? (
              <p id="adult-first" role="alert" className="m-0 text-danger">
                Tick the box first.
              </p>
            ) : null}
          </>
        ) : null}
        <p className="m-0 text-muted">The class and everything in it is deleted on the August 31 that ends its year.</p>
        <Problem failure={failure} />
        <Button type="submit" variant="primary" aria-disabled={busy}>
          Make the class
        </Button>
      </form>
    </Screen>
  );
}
