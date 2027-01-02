/** An assignment's title, when answers are checked, tries, points, the due date and the Test switch. Saved as changed. */
import { useId, useRef, useState, type ReactNode } from "react";
import { MINUTES_MAX } from "../../../../shared/questions";
import { SegmentedControl } from "../../../ui/base";
import { FIELD } from "../../../ui/base/styles";
import { Row, SwitchRow } from "../../../ui/settings/parts";
import { SettingRow } from "../../../ui/shell/settingRows";
import { dateOf, endOf } from "../../logic/assignments/dates";
import type { OpenAssignment } from "../../logic/assignments/open";
import { Card, NameField } from "../ui";
import { DateField } from "./DateField";
import { ShareCopy } from "./ShareCopy";

/** A whole number or nothing; what isn't one is said and not saved. */
function Count({
  label,
  hint,
  value,
  max,
  onChange,
  arrives,
}: {
  label: string;
  hint: string;
  value: number | null;
  max: number;
  onChange(value: number | null): void;
  arrives?: boolean;
}) {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed ?? (value === null ? "" : String(value));
  const bad = text.trim() !== "" && !(/^\d+$/.test(text.trim()) && +text >= 1 && +text <= max);
  return (
    <Row arrives={arrives}>
      <SettingRow
        name={label}
        caption={
          bad ? (
            <span id={id} role="alert" className="font-medium text-danger">
              Write a number from 1 to {max}.
            </span>
          ) : (
            <span id={id}>{hint}</span>
          )
        }
      >
        {(labelId) => (
          <input
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            aria-labelledby={labelId}
            aria-describedby={id}
            aria-invalid={bad || undefined}
            value={text}
            onChange={(e) => {
              const next = e.target.value;
              setTyped(next);
              const trimmed = next.trim();
              if (trimmed === "") onChange(null);
              else if (/^\d+$/.test(trimmed) && +trimmed >= 1 && +trimmed <= max) onChange(Number(trimmed));
            }}
            className={`min-h-(--mc-size-target) w-20 px-2 text-center tabular-nums aria-invalid:border-danger ${FIELD}`}
          />
        )}
      </SettingRow>
    </Row>
  );
}

const Rows = ({ children }: { children: ReactNode }) => <div className="mc-rows -my-2">{children}</div>;

export function SettingsForm({
  userId,
  assignmentId,
  open,
}: {
  userId: string;
  assignmentId: string;
  open: OpenAssignment;
}) {
  const settings = open.state().saved.mine.settings;
  const title = open.state().saved.mine.title;
  const [typed, setTyped] = useState<string | null>(null);
  const set = open.setSettings;
  const test = settings.test;
  // A test is checked after handing in. Turned off again, the choice from before it comes back.
  const before = useRef(settings.check);
  return (
    <div className="grid grid-cols-1 items-start tgap-4 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col tgap-4">
        <Card heading="Title and due date">
          <NameField
            label="Title"
            value={typed ?? title}
            maxLength={200}
            onChange={(value) => {
              setTyped(value);
              open.setTitle(value);
            }}
          />
          <DateField
            label="Due date"
            hint="Work handed in later is marked late."
            value={dateOf(settings.due)}
            onChange={(day) => set({ due: endOf(day) })}
          />
          <Rows>
            <SwitchRow
              label="Also lock it after the due date"
              checked={settings.lockAfterDue}
              onCheckedChange={(lockAfterDue) => set({ lockAfterDue })}
            />
          </Rows>
        </Card>
        <Card heading="Working on it">
          <Rows>
            <SwitchRow
              label="Show one question at a time"
              checked={settings.oneAtATime}
              onCheckedChange={(oneAtATime) => set({ oneAtATime })}
            />
            {test ? null : (
              <SwitchRow
                arrives
                label="Students can change work after handing in"
                checked={settings.changeAfterHandIn}
                onCheckedChange={(changeAfterHandIn) => set({ changeAfterHandIn })}
              />
            )}
          </Rows>
        </Card>
      </div>
      <div className="flex min-w-0 flex-col tgap-4">
        <Card heading="Checking and points">
          <Rows>
            {test ? (
              <Row arrives>
                <p className="m-0 leading-snug text-muted">
                  A test is checked after handing in, and can't be changed once handed in.
                </p>
              </Row>
            ) : (
              <Row arrives>
                <SettingRow name="When answers are checked">
                  {(labelId) => (
                    <SegmentedControl
                      // Its parts are one control (docs/design-system.md, section 5).
                      className="seg"
                      aria-labelledby={labelId}
                      value={settings.check}
                      options={[
                        { value: "now", label: "Right away" },
                        { value: "later", label: "After handing in" },
                      ]}
                      onValueChange={(check) => set({ check })}
                    />
                  )}
                </SettingRow>
              </Row>
            )}
            <Count
              label="Tries for each question"
              hint="Leave empty for as many as they like."
              value={settings.tries}
              max={20}
              onChange={(tries) => set({ tries })}
            />
            <SwitchRow label="Points" checked={settings.points} onCheckedChange={(points) => set({ points })} />
            <SwitchRow
              label="Partial credit"
              description="For right lines, cells, points or pairs."
              checked={settings.partial}
              onCheckedChange={(partial) => set({ partial })}
            />
          </Rows>
        </Card>
        <Card heading="Test">
          <Rows>
            <SwitchRow
              label="Give it as a test"
              description="Answers stay off the student's device until you release them."
              checked={test !== null}
              onCheckedChange={(on) => {
                if (on) before.current = settings.check;
                set(
                  on
                    ? {
                        test: { shuffle: true, numbers: false, minutes: null },
                        check: "later",
                        changeAfterHandIn: false,
                      }
                    : { test: null, check: before.current, changeAfterHandIn: true },
                );
              }}
            />
            {test ? (
              <>
                <SwitchRow
                  arrives
                  label="Shuffle the questions and choices"
                  checked={test.shuffle}
                  onCheckedChange={(shuffle) => set({ test: { ...test, shuffle } })}
                />
                <SwitchRow
                  arrives
                  label="Different numbers for each student"
                  checked={test.numbers}
                  onCheckedChange={(numbers) => set({ test: { ...test, numbers } })}
                />
                <Count
                  arrives
                  label="Time limit in minutes"
                  hint="Leave empty for none. Extra time from a student's supports is added by itself."
                  value={test.minutes}
                  max={MINUTES_MAX}
                  onChange={(minutes) => set({ test: { ...test, minutes } })}
                />
              </>
            ) : null}
          </Rows>
        </Card>
        <Card
          heading="Share with another teacher"
          about="They get their own copy. Nothing about your students goes with it."
          actions={<ShareCopy userId={userId} assignmentId={assignmentId} flush={() => open.flush()} />}
        />
      </div>
    </div>
  );
}
