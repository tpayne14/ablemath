/** The list of classes, and making one. */
import { ArrowRight, Archive, Plus, Users } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import type { MeBody } from "../../../shared/auth";
import type { ClassBody } from "../../../shared/classes";
import { Button, Field } from "../../ui/base";
import { FOCUS_RING, ICON } from "../../ui/base/styles";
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
  Banner,
  Card,
  CARD,
  CHECK,
  CHECKBOX,
  Empty,
  Go,
  LINK,
  Loading,
  NameField,
  PRIMARY_LINK,
  Problem,
  Screen,
  QUIET_LINK,
  Select,
  WRAP,
} from "./ui";
import { day, ROLES } from "./words";

function when(c: ClassBody): string {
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
  const sections = (student ? 0 : 1) + (imIn.length ? 1 : 0);
  const open = data?.classes.filter(isOpen) ?? [];
  const ended = data?.classes.filter((c) => !isOpen(c)) ?? [];
  return (
    <Screen
      heading="Your classes"
      actions={
        !student && placesForClasses(me).length ? (
          <Go to={{ name: "new-class" }} className={PRIMARY_LINK}>
            <Plus size={20} aria-hidden="true" />
            New class
          </Go>
        ) : null
      }
    >
      <YearEndWarning me={me} />
      <TierNotice me={me} />
      <Problem failure={failure} onRetry={() => void reload()} />
      {student ? null : (
        <section aria-labelledby="teach-heading" className="flex flex-col tgap-3">
          {/* Alone on the page it says no more than the page's own heading. */}
          <h2 id="teach-heading" className={sections > 1 ? HEADING : "sr-only"}>
            Classes I teach
          </h2>
          {!data && !failure ? <Loading rows={2} /> : null}
          {data && data.classes.length === 0 ? (
            <Empty icon={<Users />}>
              <p className="m-0 font-semibold">No classes yet.</p>
              <p className="m-0 mt-1 text-muted">
                A class holds its students, the work you give them and how they are doing.
              </p>
            </Empty>
          ) : null}
          <ul className={`${GRID} ${data?.classes.length ? "" : "hidden"}`} aria-labelledby="teach-heading">
            {[...open, ...ended].map((c) => (
              <ClassCard
                key={c.id}
                ended={!isOpen(c)}
                name={c.name}
                link={(look, inside) => (
                  <Go to={{ name: "students", classId: c.id }} className={look}>
                    {inside}
                  </Go>
                )}
                lines={[
                  [isOpen(c) ? "" : "Ended", c.role ? ROLES[c.role] : c.as === "admin" ? "Admin" : "Case manager"]
                    .filter(Boolean)
                    .join(" · "),
                  several ? (me.organizations.find((o) => o.id === c.organizationId)?.name ?? "") : "",
                  isOpen(c) ? when(c) : "",
                ]}
              />
            ))}
          </ul>
        </section>
      )}
      {imIn.length ? (
        <section aria-labelledby="in-heading" className="flex flex-col tgap-3">
          <h2 id="in-heading" className={HEADING}>
            Classes I'm in
          </h2>
          <ul className={GRID} aria-labelledby="in-heading">
            {imIn.map((c) => (
              <ClassCard
                key={`${c.studentId}:${c.id}`}
                // A whole page load, so nothing of another class stays in memory.
                name={c.name}
                link={(look, inside) => (
                  <a href={`${inDemo() ? "/class/demo" : "/class"}/as/${c.studentId}`} className={look}>
                    {inside}
                  </a>
                )}
                lines={[c.school]}
              />
            ))}
          </ul>
        </section>
      ) : null}
      {student && mayStartTeaching(me) ? (
        <Card
          heading="Teach with AbleMath"
          about="Make real classes. No card needed."
          className="mt-3"
          actions={
            me.trial?.used ? (
              <Go to={{ name: "plans" }} className={PRIMARY_LINK}>
                See plans
              </Go>
            ) : (
              <Go to={{ name: "new-class" }} className={PRIMARY_LINK}>
                Start a free 30-day trial
              </Go>
            )
          }
        />
      ) : null}
      {none ? (
        <div className="mt-2 flex flex-wrap items-center tgap-x-2">
          <p className="m-0 text-muted">To join a class, get a class code from your teacher.</p>
          <a href="/join" className={LINK}>
            Join your class
          </a>
        </div>
      ) : null}
      {imIn.length || !none ? <Hint context={{ kind: "mode", mode: "myClasses" }} /> : null}
    </Screen>
  );
}

const HEADING = "m-0 text-(length:--mc-text-lg) leading-snug font-semibold";
const GRID = "m-0 grid list-none tgap-3 p-0 sm:grid-cols-2 lg:grid-cols-3";
/** One class to open. The whole card is the link, so it is what a press, a switch or the keyboard's ring lands on. */
function ClassCard({
  name,
  link,
  lines,
  ended = false,
}: {
  name: string;
  link(look: string, inside: ReactNode): ReactNode;
  lines: readonly string[];
  ended?: boolean;
}) {
  return (
    <li className="flex">
      {link(
        `group flex w-full min-w-0 items-start gap-3 rounded-(--mc-radius-lg) border border-solid border-line p-4 text-fg no-underline transition-[border-color,box-shadow,translate] duration-(--mc-duration-fast) ease-(--mc-ease) hover:border-accent ${FOCUS_RING} ${
          ended
            ? "bg-transparent"
            : "bg-raised shadow-(--mc-shadow-card) hover:-translate-y-0.5 hover:shadow-(--mc-shadow)"
        }`,
        <>
          <span
            aria-hidden="true"
            className={`${ICON} size-10 rounded-(--mc-radius) ${ended ? "bg-surface-2 text-muted" : "bg-selected text-accent"}`}
          >
            {ended ? <Archive /> : <Users />}
          </span>
          <span className={`flex flex-1 flex-col gap-0.5 leading-snug ${WRAP}`}>
            <span className="font-semibold group-hover:text-accent">{name}</span>
            {lines.filter(Boolean).map((line) => (
              <span key={line} className="text-(length:--mc-text-sm) text-muted">
                {line}
              </span>
            ))}
          </span>
          <ArrowRight
            size={18}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-muted transition-[translate,color] duration-(--mc-duration-fast) ease-(--mc-ease) group-hover:translate-x-0.5 group-hover:text-accent rtl:-scale-x-100"
          />
        </>,
      )}
    </li>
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
    <div className="@container w-full">
      <div className="grid grid-cols-1 tgap-4 @md:grid-cols-2 @4xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] @max-4xl:[&>:first-child]:col-span-full">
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
        <Banner tone="locked">You can't make classes. Ask your school's admin.</Banner>
      </Screen>
    );
  }
  return (
    <Screen heading="New class">
      {/* The page's policy blocks form submission; this is handled here. */}
      <form noValidate className={`flex flex-col items-start tgap-5 ${CARD}`} onSubmit={(e) => void submit(e)}>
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
          <div>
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
          </div>
        ) : null}
        <p className="m-0 text-muted">The class and everything in it is deleted on the August 31 that ends its year.</p>
        <Problem failure={failure} />
        <div className="flex flex-wrap items-center tgap-2">
          <Button type="submit" variant="primary" aria-disabled={busy}>
            Make the class
          </Button>
          <Go to={{ name: "classes" }} className={QUIET_LINK}>
            Cancel
          </Go>
        </div>
      </form>
    </Screen>
  );
}
