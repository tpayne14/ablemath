/**
 * Editing one question, in a dialog: its words, choices, points, right answer and made-up numbers, with what each
 * student would get and a place to try an answer. Nothing changes until Save, and Save waits until the computer can
 * read everything it must check against.
 */
import { Circle, CircleCheckBig, Minus, PencilLine, Plus, Shuffle, Trash2 } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { useStore } from "zustand";
import { announce } from "../../../a11y/announcer";
import { Button, Dialog, SegmentedControl, Switch, ToggleButton } from "../../../ui/base";
import { FIELD } from "../../../ui/base/styles";
import { SettingRow } from "../../../ui/shell/settingRows";
import { newId } from "../../../doc/factories";
import { PROMPT_MAX, type Key, type Labelled, type Question } from "../../../../shared/questions";
import {
  build,
  draftOf,
  newVariable,
  nextName,
  preview,
  type Draft,
  type VariableDraft,
} from "../../logic/questions/draft";
import { canCheck, createQuestionSet, type QuestionSetStore } from "../../logic/questions/set";
import { CARD, NameField } from "../ui";
import { AnswerBody } from "./AnswerBody";
import { MakeBody } from "./MakeBody";
import { Verdict, Words } from "./parts";
import { TypeIcon } from "./TypeIcon";
import { PROBLEMS, TYPE_NAMES } from "./words";

const GROUP = "m-0 flex min-w-0 flex-col tgap-2 border-0 p-0";
const LEGEND = "mb-2 p-0 font-semibold";
const HINT = "m-0 text-(length:--mc-text-sm) leading-snug text-muted";
const ROW = "flex flex-wrap tgap-2";
/** A switch whose words stand level with the fields; its hover fill reaches a little past them. */
const SWITCH = "-mx-3 w-[calc(100%+1.5rem)]!";
/** Short fields side by side, as many as fit. */
const SHORT = "grid grid-cols-[repeat(auto-fit,minmax(min(100%,6rem),1fr))] items-end tgap-3";

/** What is wrong with a field: shown once something is typed in it, and for an empty one once Save was pressed. */
type ErrorOf = (field: string, value: string) => string | undefined;

function Items({
  what,
  list,
  field,
  error,
  onChange,
  children,
}: {
  what: string;
  list: Labelled[];
  field: string;
  error: ErrorOf;
  onChange(list: Labelled[]): void;
  children?(item: Labelled, at: number): React.ReactNode;
}) {
  return (
    <fieldset className={GROUP}>
      <legend className={LEGEND}>{what}s</legend>
      {list.map((item, i) => (
        <div key={item.id} data-anim="collapse">
          <NameField
            inline
            label={`${what} ${i + 1}`}
            value={item.text}
            maxLength={500}
            error={error(`${field}:${item.id}`, item.text)}
            onChange={(value) => onChange(list.map((o) => (o.id === item.id ? { ...o, text: value } : o)))}
            after={
              <span className="flex shrink-0 tgap-1">
                {children?.(item, i)}
                <Button
                  variant="quiet"
                  iconOnly
                  icon={<Trash2 size={18} />}
                  aria-label={`Remove ${what.toLowerCase()} ${i + 1}`}
                  onClick={() => onChange(list.filter((o) => o.id !== item.id))}
                />
              </span>
            }
          />
        </div>
      ))}
      <Button
        variant="quiet"
        icon={<Plus size={18} />}
        className="self-start"
        onClick={() => onChange([...list, { id: newId(), text: "" }])}
      >
        Add {/^[AEIOU]/.test(what) ? "an" : "a"} {what.toLowerCase()}
      </Button>
    </fieldset>
  );
}

function MathKey({ draft, set, error }: Fields) {
  return (
    <>
      <NameField
        maxLength={500}
        label="Right answer"
        value={draft.answer}
        error={error("answer", draft.answer)}
        onChange={(value) => set({ answer: value })}
      />
      <SettingRow name="How it must be written">
        {(labelId) => (
          <SegmentedControl
            // Its parts are one control (docs/design-system.md, section 5).
            className="seg"
            aria-labelledby={labelId}
            value={draft.form}
            options={[
              { value: "equal", label: "Any equal form" },
              { value: "exact", label: "Exactly so" },
            ]}
            onValueChange={(form) => set({ form })}
          />
        )}
      </SettingRow>
    </>
  );
}

interface Fields {
  draft: Draft;
  set(change: Partial<Draft>): void;
  error: ErrorOf;
}

function Tolerance({ draft, set, error }: Fields) {
  return (
    <NameField
      maxLength={500}
      label="How far off a decimal may be"
      hint="Leave empty for none"
      value={draft.tolerance}
      error={error("tolerance", draft.tolerance)}
      onChange={(value) => set({ tolerance: value })}
    />
  );
}

/** A choice marked as right: a toggle, so it is a button to the keyboard, dwell and switch scanning alike. */
function RightToggle({ draft, set, item, at, several }: Fields & { item: Labelled; at: number; several: boolean }) {
  const on = draft.correct.includes(item.id);
  return (
    <ToggleButton
      pressed={on}
      icon={on ? <CircleCheckBig size={18} /> : <Circle size={18} />}
      aria-label={`Right: choice ${at + 1}`}
      onPressedChange={() => {
        const others = draft.correct.filter((id) => id !== item.id);
        set({ correct: on ? others : several ? [...others, item.id] : [item.id] });
      }}
    >
      Right
    </ToggleButton>
  );
}

/** One box of the table being made: what it shows, or, where students fill it, the value that is right. */
function TableCell({
  value,
  label,
  fills,
  error,
  onChange,
}: {
  value: string;
  label: string;
  fills?: boolean;
  error?: string;
  onChange(value: string): void;
}) {
  const id = useId();
  return (
    <>
      <textarea
        data-text-entry=""
        rows={1}
        maxLength={500}
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? id : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[\r\n]+/g, " "))}
        className={`field-sizing-content min-h-(--mc-size-target) w-full min-w-16 resize-none px-2 py-2 leading-(--mc-leading) aria-invalid:border-danger ${FIELD} ${fills ? "border-dashed" : ""}`}
      />
      {error ? (
        <span id={id} className="mt-1 block leading-snug text-danger">
          {error}
        </span>
      ) : null}
    </>
  );
}

/** Half the room between two boxes, on each side of each. */
const CELL = "p-[max(0.25rem,calc(var(--mc-size-gap)/2))]";
const TABLE_HEAD = `${CELL} text-start text-(length:--mc-text-sm) font-medium text-muted`;

/** The table as students will see it, typed straight into, with a pencil on each box for the ones they fill. */
function TableFields({ draft, set, error }: Fields) {
  const setRow = (r: number, c: number, cell: string | null) =>
    set({ rows: draft.rows.map((row, i) => (i === r ? row.map((v, j) => (j === c ? cell : v)) : row)) });
  return (
    <fieldset className={GROUP}>
      <legend className={LEGEND}>Table</legend>
      <p className={HINT}>A box with its pencil pressed is for the student to fill: type its right value.</p>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0">
          <thead>
            <tr>
              <td />
              {draft.columns.map((column, c) => (
                <th key={c} scope="col" className={TABLE_HEAD}>
                  <TableCell
                    label={`Heading of column ${c + 1}`}
                    value={column}
                    onChange={(value) => set({ columns: draft.columns.map((v, i) => (i === c ? value : v)) })}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {draft.rows.map((row, r) => (
              <tr key={r}>
                <th scope="row" className={TABLE_HEAD}>
                  <span className="sr-only">Row </span>
                  {r + 1}
                </th>
                {row.map((cell, c) => {
                  const name = `row ${r + 1}, column ${c + 1}`;
                  const at = `${r},${c}`;
                  const fills = cell === null;
                  return (
                    <td
                      key={c}
                      className={`${CELL} align-top transition-colors duration-(--mc-duration-fast) ${fills ? "rounded-(--mc-radius) bg-selected" : ""}`}
                    >
                      <div className="flex items-start tgap-1">
                        <div className="min-w-0 flex-1">
                          {fills ? (
                            <TableCell
                              fills
                              label={`Right value of ${name}`}
                              value={draft.cells[at] ?? ""}
                              error={error(`cell:${at}`, draft.cells[at] ?? "")}
                              onChange={(value) => set({ cells: { ...draft.cells, [at]: value } })}
                            />
                          ) : (
                            <TableCell
                              label={`Shown in ${name}`}
                              value={cell}
                              onChange={(value) => setRow(r, c, value)}
                            />
                          )}
                        </div>
                        <ToggleButton
                          pressed={fills}
                          variant="quiet"
                          iconOnly
                          icon={<PencilLine size={18} />}
                          aria-label={`Students fill it: ${name}`}
                          onPressedChange={(on) => setRow(r, c, on ? null : "")}
                        />
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error("table", "x") ? <p className="m-0 text-danger">{error("table", "x")}</p> : null}
      <div className={ROW}>
        <Button
          variant="quiet"
          icon={<Plus size={18} />}
          onClick={() => set({ rows: [...draft.rows, draft.columns.map(() => null)] })}
        >
          Add a row
        </Button>
        <Button
          variant="quiet"
          icon={<Plus size={18} />}
          aria-disabled={draft.columns.length >= 6}
          onClick={() => set({ columns: [...draft.columns, ""], rows: draft.rows.map((row) => [...row, null]) })}
        >
          Add a column
        </Button>
        <Button
          variant="quiet"
          icon={<Minus size={18} />}
          aria-disabled={draft.rows.length <= 1}
          onClick={() => set({ rows: draft.rows.slice(0, -1) })}
        >
          Remove the last row
        </Button>
        <Button
          variant="quiet"
          icon={<Minus size={18} />}
          aria-disabled={draft.columns.length <= 1}
          onClick={() => set({ columns: draft.columns.slice(0, -1), rows: draft.rows.map((row) => row.slice(0, -1)) })}
        >
          Remove the last column
        </Button>
      </div>
    </fieldset>
  );
}

function TypeFields(props: Fields) {
  const { draft, set, error } = props;
  // Asked for once there is something to choose from.
  const unchosen = error("correct", draft.choices.some((c) => c.text.trim()) ? "x" : "");
  switch (draft.type) {
    case "number":
      return <MathKey {...props} />;
    case "open":
      return <p className={HINT}>Students type, dictate or draw an answer. You look at it.</p>;
    case "choice":
      return (
        <>
          <Items
            what="Choice"
            field="choice"
            list={draft.choices}
            error={error}
            onChange={(choices) => set({ choices })}
          >
            {(item, at) => <RightToggle {...props} item={item} at={at} several={draft.several} />}
          </Items>
          {unchosen ? <p className="m-0 text-danger">{unchosen}</p> : null}
          <Switch
            className={SWITCH}
            label="Students may choose several"
            checked={draft.several}
            onCheckedChange={(several) => set({ several, correct: draft.correct.slice(0, several ? undefined : 1) })}
          />
        </>
      );
    case "geometry":
      return (
        <>
          <p className={HINT}>Draw the figure on the board beside the question.</p>
          <Switch
            className={SWITCH}
            label="Students give a measure instead of picking a part"
            checked={draft.measure}
            onCheckedChange={(measure) => set({ measure })}
          />
          {draft.measure ? (
            <MathKey {...props} />
          ) : (
            <>
              <Items
                what="Part"
                field="choice"
                list={draft.choices}
                error={error}
                onChange={(choices) => set({ choices })}
              >
                {(item, at) => <RightToggle {...props} item={item} at={at} several />}
              </Items>
              {unchosen ? <p className="m-0 text-danger">{unchosen}</p> : null}
            </>
          )}
        </>
      );
    case "steps":
      return (
        <>
          <NameField
            maxLength={500}
            label="The problem students start from"
            value={draft.given}
            error={error("given", draft.given)}
            onChange={(value) => set({ given: value })}
          />
          <MathKey {...props} />
        </>
      );
    case "graph":
      return (
        <>
          <fieldset className={GROUP}>
            <legend className={LEGEND}>The grid</legend>
            <div className={SHORT}>
              {(
                [
                  ["xMin", "Across from"],
                  ["xMax", "Across to"],
                  ["yMin", "Up from"],
                  ["yMax", "Up to"],
                ] as const
              ).map(([side, label]) => (
                <NameField
                  maxLength={500}
                  key={side}
                  label={label}
                  value={draft.window[side]}
                  onChange={(value) => set({ window: { ...draft.window, [side]: value } })}
                />
              ))}
            </div>
            {error("window", "x") ? <p className="m-0 text-danger">{error("window", "x")}</p> : null}
          </fieldset>
          <Switch
            className={SWITCH}
            label="Any points on a line are right"
            checked={draft.onLine}
            onCheckedChange={(onLine) => set({ onLine })}
          />
          {draft.onLine ? (
            <NameField
              maxLength={500}
              label="The line"
              value={draft.line}
              error={error("line", draft.line)}
              onChange={(value) => set({ line: value })}
            />
          ) : (
            <NameField
              maxLength={500}
              label="Right points"
              hint="Like (1, 2), (3, 4)"
              value={draft.plotted}
              error={error("plotted", draft.plotted)}
              onChange={(value) => set({ plotted: value })}
            />
          )}
        </>
      );
    case "table":
      return <TableFields {...props} />;
    case "match":
      return (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] tgap-4">
            <Items what="Item" field="item" list={draft.items} error={error} onChange={(items) => set({ items })} />
            <Items
              what="Target"
              field="target"
              list={draft.targets}
              error={error}
              onChange={(targets) => set({ targets })}
            />
          </div>
          <fieldset className={GROUP}>
            <legend className={LEGEND}>Which goes with which</legend>
            {draft.items.map((item, i) => (
              <div key={item.id} className="flex flex-wrap items-center tgap-x-3 tgap-y-1.5">
                <span className="min-w-16 flex-[0_1_8rem] leading-snug [overflow-wrap:anywhere]">
                  {item.text || `Item ${i + 1}`}
                </span>
                <div className="flex min-w-0 flex-[1_1_12rem] flex-wrap tgap-1">
                  {draft.targets.map((target, t) => (
                    <ToggleButton
                      key={target.id}
                      pressed={draft.pairs[item.id] === target.id}
                      aria-label={`${item.text || `Item ${i + 1}`} goes with ${target.text || `target ${t + 1}`}`}
                      onPressedChange={() => set({ pairs: { ...draft.pairs, [item.id]: target.id } })}
                    >
                      {target.text || `Target ${t + 1}`}
                    </ToggleButton>
                  ))}
                </div>
                {error(`pair:${item.id}`, item.text) ? (
                  <p className="m-0 basis-full text-danger">{error(`pair:${item.id}`, item.text)}</p>
                ) : null}
              </div>
            ))}
          </fieldset>
        </>
      );
  }
}

function Numbers({ draft, set, error }: Fields) {
  const change = (at: number, to: Partial<VariableDraft>) =>
    set({ variables: draft.variables.map((v, i) => (i === at ? { ...v, ...to } : v)) });
  const next = nextName(draft.variables);
  return (
    <fieldset className={GROUP}>
      <legend className={LEGEND}>Made-up numbers</legend>
      <p className={HINT}>
        Write [[a]] where a number should be made up for each student, in the question and its answer.
      </p>
      {draft.variables.map((v, i) => (
        <fieldset
          key={v.name}
          data-anim="collapse"
          className="m-0 min-w-0 rounded-(--mc-radius) border border-solid border-line p-3"
        >
          <legend className="sr-only">[[{v.name}]]</legend>
          <div className="flex flex-col tgap-3">
            <div className="flex items-center justify-between gap-2">
              <b aria-hidden="true" className="font-mono font-semibold">
                [[{v.name}]]
              </b>
              <Button
                variant="quiet"
                iconOnly
                icon={<Trash2 size={18} />}
                aria-label={`Remove [[${v.name}]]`}
                onClick={() => set({ variables: draft.variables.filter((_, j) => j !== i) })}
              />
            </div>
            <Switch
              className={SWITCH}
              label="Worked out from the others"
              checked={v.worked}
              onCheckedChange={(worked) => change(i, { worked })}
            />
            {v.worked ? (
              <NameField
                maxLength={500}
                label={`How [[${v.name}]] is worked out`}
                hint="Like 2 * [[a]] + 1"
                value={v.from}
                error={error(`variable:${i}`, v.from)}
                onChange={(value) => change(i, { from: value })}
              />
            ) : (
              <div className={SHORT}>
                {(
                  [
                    ["min", "Smallest"],
                    ["max", "Largest"],
                    ["step", "Step"],
                    ["not", "Never (commas)"],
                  ] as const
                ).map(([key, label]) => (
                  <NameField
                    maxLength={500}
                    key={key}
                    label={`${label} for [[${v.name}]]`}
                    value={v[key]}
                    error={key === "min" ? error(`variable:${i}`, v.min) : undefined}
                    onChange={(value) => change(i, { [key]: value })}
                  />
                ))}
              </div>
            )}
          </div>
        </fieldset>
      ))}
      {next ? (
        <Button
          variant="quiet"
          icon={<Plus size={18} />}
          className="self-start"
          onClick={() => set({ variables: [...draft.variables, newVariable(next)] })}
        >
          Add a made-up number
        </Button>
      ) : null}
    </fieldset>
  );
}

/** One student's copy of the question as written, and a place to answer it and have it checked. */
function TryIt({ built }: { built: NonNullable<ReturnType<typeof build>["result"]> }) {
  const [seed, setSeed] = useState(1);
  const { question, key } = useMemo(() => preview(built.question, built.key, seed), [built, seed]);
  const store = useMemo(
    () =>
      createQuestionSet({
        mode: "answer",
        questions: [question],
        keys: key ? { [question.id]: key } : {},
        check: true,
      }),
    [question, key],
  );
  const state = useStore(store);
  const madeUp = Boolean(built.question.variables?.length);
  return (
    <>
      <p className="m-0 leading-snug font-medium">
        <Words text={question.prompt} />
      </p>
      {question.type === "open" ? (
        <MakeBody question={question} answerKey={key} />
      ) : (
        <>
          <AnswerBody
            question={question}
            name="Try it"
            answer={state.answers[question.id]}
            result={state.results[question.id]}
            onAnswer={(answer) => state.answer(question.id, answer)}
          />
          <Button
            className="self-start"
            aria-disabled={!canCheck(state, question.id) || !state.answers[question.id] || undefined}
            onClick={() => state.checkNow(question.id)}
          >
            Check the answer
          </Button>
          <Verdict result={state.results[question.id]} />
        </>
      )}
      {madeUp ? (
        // The numbers differ from student to student, and so does what is right.
        <div className="flex flex-col items-start tgap-2 border-0 border-t border-solid border-line pt-3">
          {question.type === "open" ? null : <MakeBody question={question} answerKey={key} />}
          <Button icon={<Shuffle size={18} />} onClick={() => setSeed((s) => s + 1)}>
            Show other numbers
          </Button>
        </div>
      ) : null}
    </>
  );
}

/** The kinds whose answers are numbers, which may be allowed to be a little off. */
const mayBeOff = (draft: Draft) =>
  ["number", "steps", "graph", "table"].includes(draft.type) || (draft.type === "geometry" && draft.measure);

export function Editor({
  set: store,
  id,
  name,
  onClose,
  fresh,
  onSave,
}: {
  set: QuestionSetStore;
  id: string;
  name: string;
  onClose(): void;
  /** For a question that doesn't exist yet: what it starts as. */
  fresh?: Draft;
  /** What Save does with it, in place of changing it in the set. False: it couldn't be. */
  onSave?(question: Question, key: Key | undefined): boolean;
}) {
  // How it was when editing began, so that a change made elsewhere meanwhile isn't written over unseen.
  const [from] = useState(() => {
    const { questions, keys } = store.getState();
    const question = questions[id];
    return question && { question, ...(keys[id] && { key: keys[id] }) };
  });
  const [draft, setDraft] = useState(() => fresh ?? draftOf(from!.question, from!.key));
  const [tried, setTried] = useState(false);
  const built = useMemo(() => build(draft), [draft]);
  const change = (part: Partial<Draft>) => setDraft((d) => ({ ...d, ...part }));
  const error: ErrorOf = (field, value) => {
    const problem = built.problems.find((p) => p.field === field);
    return problem && (tried || value.trim()) ? PROBLEMS[problem.code] : undefined;
  };
  const save = () => {
    const done =
      built.result &&
      (onSave
        ? onSave(built.result.question, built.result.key)
        : store.getState().change(built.result.question, built.result.key, from));
    if (done) {
      announce(`${name} saved`);
      onClose();
      return;
    }
    setTried(true);
    announce("Not saved yet. Fix what is marked.", "assertive");
  };
  const left = built.problems.length;
  return (
    <Dialog
      open
      size="lg"
      onClose={onClose}
      // A short title and nothing under it: at 200% text on a phone the header and buttons leave little room.
      title={name}
      footer={
        <>
          {tried && left ? (
            <p role="alert" className="m-0 me-auto min-w-0 flex-[1_1_12rem] leading-snug text-danger">
              {left === 1 ? "1 thing" : `${left} things`} to fix before it can be saved.
            </p>
          ) : null}
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save}>
            Save
          </Button>
        </>
      }
    >
      {/* Side by side where both fit, each scrolling by itself; else one under the other, scrolling together. */}
      <div className="@container h-full">
        <div className="grid min-h-full grid-cols-1 @min-[44rem]:h-full @min-[44rem]:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="flex min-w-0 flex-col tgap-5 p-(--mc-pad) @min-[44rem]:overflow-y-auto">
            <p className="m-0 flex items-center gap-2 font-medium text-muted">
              <TypeIcon type={draft.type} />
              {TYPE_NAMES[draft.type]}
            </p>
            <NameField
              label="Question"
              value={draft.prompt}
              maxLength={PROMPT_MAX}
              error={error("prompt", draft.prompt)}
              onChange={(prompt) => change({ prompt })}
            />
            <TypeFields draft={draft} set={change} error={error} />
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] tgap-4">
              <NameField
                maxLength={500}
                label="Points"
                hint="Leave empty for none"
                value={draft.points}
                error={error("points", draft.points)}
                onChange={(value) => change({ points: value })}
              />
              {mayBeOff(draft) ? <Tolerance draft={draft} set={change} error={error} /> : null}
            </div>
            <Numbers draft={draft} set={change} error={error} />
          </div>
          <section
            aria-label="What a student gets"
            className="flex min-w-0 flex-col tgap-3 border-0 border-t border-solid border-line bg-page p-(--mc-pad) @min-[44rem]:overflow-y-auto @min-[44rem]:border-s @min-[44rem]:border-t-0"
          >
            <h3 className="m-0 text-(length:--mc-text-sm) font-semibold text-muted">What a student gets</h3>
            <div className={`flex flex-col tgap-3 ${CARD}`}>
              {built.result ? (
                <TryIt built={built.result} />
              ) : (
                <>
                  {draft.prompt.trim() ? (
                    <p className="m-0 leading-snug font-medium">
                      <Words text={draft.prompt} />
                    </p>
                  ) : null}
                  <p className="m-0 leading-snug text-muted">Fill in the answer to try it.</p>
                </>
              )}
            </div>
          </section>
        </div>
      </div>
    </Dialog>
  );
}
