/**
 * The settings a person changes while working, each as one row: its name, then its control. The gear's panel
 * (QuickSettings), the full Settings and the class pages' Display settings all use these, so one setting looks, reads
 * and answers the same wherever it is met.
 */
import { Minus, Plus } from "lucide-react";
import { useId, type ReactNode } from "react";
import { announce } from "../../a11y/announcer";
import { FONTS, THEMES, useSettings, type ButtonSize, type FontSetting } from "../../settings/settings";
import { Button, SegmentedControl, type SegmentedOption } from "../base";
import { FIELD, TRAY } from "../base/styles";
import { changeLook } from "./changeLook";
import { stepScale } from "./textScale";
import { WORKSPACES, workspaceOf } from "./workspaces";

const BUTTONS: readonly SegmentedOption<ButtonSize>[] = [
  { value: "compact", label: "Compact" },
  { value: "accessible", label: "Accessible" },
  { value: "largest", label: "Largest" },
];

/** A setting's name, and its control at the end of the line (under the name where there is no room beside it). */
export function SettingRow({
  name,
  caption,
  children,
}: {
  name: string;
  caption?: ReactNode;
  children(labelId: string): ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <span id={id} className="font-medium">
          {name}
        </span>
        {children(id)}
      </div>
      {caption ? <span className="text-(length:--mc-text-sm) leading-snug text-muted">{caption}</span> : null}
    </div>
  );
}

/**
 * A setting with two to five short choices. `seg`: a segmented control's parts touch, one control to the layout check
 * (scripts/check-overlap.mjs).
 */
export function Choice<T extends string | number>(props: {
  name: string;
  caption?: ReactNode;
  options: readonly (Omit<SegmentedOption, "value"> & { value: T })[];
  value: T;
  onChange(value: T): void;
}) {
  return (
    <SettingRow name={props.name} caption={props.caption}>
      {(labelId) => (
        <SegmentedControl
          aria-labelledby={labelId}
          className="seg max-w-full max-md:w-full"
          options={props.options.map((o) => ({ ...o, value: String(o.value) }))}
          value={String(props.value)}
          onValueChange={(v) => props.onChange(props.options.find((o) => String(o.value) === v)!.value)}
        />
      )}
    </SettingRow>
  );
}

export function ThemeRow({ caption }: { caption?: ReactNode }) {
  const theme = useSettings((s) => s.theme);
  return (
    <Choice
      name="Theme"
      caption={caption}
      options={THEMES}
      value={theme}
      onChange={(value) => changeLook({ theme: value })}
    />
  );
}

export function TextSizeRow() {
  const { textScale, update } = useSettings();
  const step = (direction: 1 | -1) => {
    const next = stepScale(textScale, direction);
    if (next === textScale) return;
    update({ textScale: next });
    announce(`Text size ${Math.round(next * 100)}%`);
  };
  return (
    <SettingRow name="Text size">
      {(labelId) => (
        <span role="group" aria-labelledby={labelId} className={`flex items-center gap-(--mc-size-gap) ${TRAY}`}>
          <Button
            variant="quiet"
            iconOnly
            icon={<Minus size={20} />}
            aria-label="Smaller text"
            disabled={stepScale(textScale, -1) === textScale}
            onClick={() => step(-1)}
          />
          <span aria-live="off" className="min-w-12 text-center font-medium tabular-nums">
            {Math.round(textScale * 100)}%
          </span>
          <Button
            variant="quiet"
            iconOnly
            icon={<Plus size={20} />}
            aria-label="Bigger text"
            disabled={stepScale(textScale, 1) === textScale}
            onClick={() => step(1)}
          />
        </span>
      )}
    </SettingRow>
  );
}

export function ButtonSizeRow({ caption }: { caption?: ReactNode }) {
  const buttonSize = useSettings((s) => s.buttonSize);
  return (
    <Choice
      name="Buttons"
      caption={caption}
      options={BUTTONS}
      value={buttonSize}
      onChange={(value) => changeLook({ buttonSize: value })}
    />
  );
}

export function FontRow({ caption }: { caption?: ReactNode }) {
  const font = useSettings((s) => s.font);
  return (
    <Choice<FontSetting>
      name="Font"
      caption={caption}
      options={FONTS.map((f) => ({ value: f.value, label: f.label, style: { fontFamily: f.family } }))}
      value={font}
      onChange={(value) => changeLook({ font: value })}
    />
  );
}

/** Which course's tools the dock shows after the everyday ones. */
export function WorkspaceRow() {
  const id = useId();
  const workspace = useSettings((s) => s.workspace);
  const update = useSettings((s) => s.update);
  return (
    <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
      <label htmlFor={id} className="font-medium">
        Workspace
      </label>
      <select
        id={id}
        value={workspaceOf(workspace).id}
        onChange={(e) => {
          update({ workspace: e.target.value });
          announce(`${workspaceOf(e.target.value).label} workspace`);
        }}
        className={`min-h-(--mc-size-target) max-w-full min-w-0 px-3 ${FIELD}`}
      >
        {WORKSPACES.map((w) => (
          <option key={w.id} value={w.id}>
            {w.label}
          </option>
        ))}
      </select>
    </span>
  );
}

const VIEWS: readonly SegmentedOption<"simple" | "advanced">[] = [
  { value: "simple", label: "Simple" },
  { value: "advanced", label: "Advanced" },
];

/** Simple keeps only the actions used most in the bars; every other one stays in the menus and the command field. */
export function ViewRow() {
  const view = useSettings((s) => s.view);
  const update = useSettings((s) => s.update);
  return (
    <Choice
      name="View"
      options={VIEWS}
      value={view}
      onChange={(value) => {
        update({ view: value });
        announce(`${value === "simple" ? "Simple" : "Advanced"} view`);
      }}
    />
  );
}

const MODES: readonly SegmentedOption<"student" | "teacher">[] = [
  { value: "student", label: "Student" },
  { value: "teacher", label: "Teacher" },
];

/**
 * Student or Teacher (Phase 1, 1.7). Student is the cleaner board: the Simple view. Teacher is the Advanced view, and
 * adds the Class button and what only a teacher puts on a board. Choosing one sets the view to match; the View choice
 * can still change it afterwards. Nothing is locked in either: every tool stays one command away.
 */
export function ModeRow() {
  const mode = useSettings((s) => s.mode);
  const update = useSettings((s) => s.update);
  return (
    <Choice
      name="Mode"
      options={MODES}
      value={mode}
      onChange={(value) => {
        update({ mode: value, view: value === "teacher" ? "advanced" : "simple" });
        announce(value === "teacher" ? "Teacher mode, Advanced view" : "Student mode, Simple view");
      }}
    />
  );
}
