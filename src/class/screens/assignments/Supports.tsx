/** A student's supports that only a teacher sets (B7). They apply to every assignment by themselves. */
import { useState } from "react";
import type { StudentBody } from "../../../../shared/classes";
import type { ProfileBody } from "../../../../shared/work";
import { announce } from "../../../a11y/announcer";
import { Button, Dialog, Switch } from "../../../ui/base";
import { failureOf } from "../../logic/api";
import { api } from "../../logic/endpoints";
import { useAction, useLoad } from "../hooks";
import { useReadOnly } from "../keeping/useReadOnly";
import { Person } from "../Person";
import { Banner, Problem, Select } from "../ui";

const SUPPORTS = [
  { key: "hints", label: "Hints", description: "On a test too. Other work has them anyway." },
  { key: "calculator", label: "Calculator", description: "On a test too. Other work has it anyway." },
  { key: "fewerQuestions", label: "Fewer questions", description: "You choose which ones when you give the work." },
] as const;
const TIMES = [1, 1.25, 1.5, 2, 3];
const WRAPS = "[&>span:first-child]:min-w-0 [&>span:first-child]:[overflow-wrap:anywhere]";

function Fields({
  start,
  student,
  userId,
  onDone,
  onStale,
  onClose,
  readOnly,
}: {
  readOnly?: boolean;
  start: ProfileBody;
  student: Pick<StudentBody, "id" | "name">;
  userId: string;
  onDone(): void;
  onStale(): void;
  onClose(): void;
}) {
  const [profile, setProfile] = useState(start);
  const action = useAction();
  const { off } = useReadOnly();
  const save = () =>
    void action.run(async () => {
      try {
        await api.saveProfile(userId, student.id, profile);
      } catch (caught) {
        // Someone else saved first: theirs is shown, to change again.
        if (failureOf(caught) === "conflict") onStale();
        throw caught;
      }
      onDone();
    });
  const times = TIMES.includes(profile.extraTime) ? TIMES : [...TIMES, profile.extraTime].sort();
  return (
    <div className="flex flex-col tgap-3">
      <Person name={student.name} />
      {readOnly ? <Banner tone="info">You can look at these, not change them.</Banner> : null}
      <fieldset disabled={readOnly} className="mc-rows m-0 min-w-0 border-0 p-0">
        <div className="py-3">
          <Select
            label="Time on timed work"
            value={String(profile.extraTime)}
            onChange={(value) => setProfile({ ...profile, extraTime: Number(value) })}
            options={times.map((t) => ({ value: String(t), label: t === 1 ? "The usual time" : `${t} times as long` }))}
          />
        </div>
        {SUPPORTS.map(({ key, label, description }) => (
          <div key={key} className="py-1">
            <Switch
              className={`-mx-3 w-[calc(100%+1.5rem)]! ${WRAPS}`}
              label={label}
              description={description}
              checked={profile[key]}
              onCheckedChange={(on) => setProfile({ ...profile, [key]: on })}
            />
          </div>
        ))}
      </fieldset>
      <Problem failure={action.failure} />
      <div className="flex flex-wrap justify-end tgap-2">
        <Button variant={readOnly ? "default" : "quiet"} onClick={onClose}>
          {readOnly ? "Close" : "Cancel"}
        </Button>
        {readOnly ? null : (
          <Button variant="primary" aria-disabled={action.busy} onClick={save} {...off}>
            Save
          </Button>
        )}
      </div>
    </div>
  );
}

export function Supports({
  student,
  userId,
  onClose,
  readOnly,
}: {
  student: Pick<StudentBody, "id" | "name">;
  userId: string;
  onClose(): void;
  /** An admin's: seen, never saved. */
  readOnly?: boolean;
}) {
  const { data, failure, reload } = useLoad(student.id, () => api.profile(student.id));
  const [stale, setStale] = useState(false);
  return (
    <Dialog open title="Supports" onClose={onClose}>
      {stale ? (
        <div className="mb-3">
          <Banner tone="problem" role="alert">
            Someone else changed these first. This is what they are now.
          </Banner>
        </div>
      ) : null}
      {data ? (
        <Fields
          key={data.version}
          start={data}
          student={student}
          userId={userId}
          readOnly={readOnly}
          onClose={onClose}
          onStale={() => {
            setStale(true);
            void reload();
          }}
          onDone={() => {
            announce("Supports saved");
            onClose();
          }}
        />
      ) : (
        <Problem failure={failure} onRetry={() => void reload()} />
      )}
    </Dialog>
  );
}
