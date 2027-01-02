/**
 * What every section of Settings is made of: groups of rows with a hairline between them, one row for each setting, its
 * name at the start and its control at the end (docs/design-system.md, section 9).
 */
import { useId, type ComponentProps, type ReactNode } from "react";
import { Switch } from "../base";
import { FIELD } from "../base/styles";
import { SettingRow } from "../shell/settingRows";

/** Rows that belong together, under a heading where the section has more than one group. */
export function Group({ heading, children }: { heading?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={heading ? id : undefined} className="flex flex-col">
      {heading ? (
        <h4 id={id} className="m-0 pt-2 pb-0.5 text-(length:--mc-text-sm) leading-snug font-semibold text-muted">
          {heading}
        </h4>
      ) : null}
      <div className="mc-rows">{children}</div>
    </section>
  );
}

/** One row of a group. `arrives`: it comes and goes with the setting above it, and opens the room it needs. */
export function Row({ arrives = false, children }: { arrives?: boolean; children: ReactNode }) {
  return (
    <div data-anim={arrives ? "collapse" : undefined} className="py-3">
      {children}
    </div>
  );
}

/** A setting that is on or off. The whole row is the switch; its hover fill reaches a little past the others' words. */
export function SwitchRow({ arrives = false, ...props }: ComponentProps<typeof Switch> & { arrives?: boolean }) {
  return (
    <div data-anim={arrives ? "collapse" : undefined} className="py-1">
      <Switch {...props} className="-mx-3 w-[calc(100%+1.5rem)]!" />
    </div>
  );
}

/** A setting chosen from a list that is too long, or whose names are, for a row of buttons. */
export function SelectRow({
  name,
  caption,
  value,
  onChange,
  after,
  children,
}: {
  name: string;
  caption?: ReactNode;
  value: string;
  onChange(value: string): void;
  /** What goes with the list, after it ("Try it"). */
  after?: ReactNode;
  children: ReactNode;
}) {
  const noteId = useId();
  return (
    <Row>
      <SettingRow name={name} caption={caption ? <span id={noteId}>{caption}</span> : undefined}>
        {(labelId) => (
          <span
            className={`flex min-w-0 shrink grow-0 items-center gap-2 max-md:basis-full ${after ? "basis-[28rem]" : "basis-96"}`}
          >
            <select
              value={value}
              aria-labelledby={labelId}
              aria-describedby={caption ? noteId : undefined}
              onChange={(e) => onChange(e.target.value)}
              className={`min-h-(--mc-size-target) min-w-0 flex-1 px-3 text-ellipsis ${FIELD}`}
            >
              {children}
            </select>
            {after}
          </span>
        )}
      </SettingRow>
    </Row>
  );
}

/** Something to know about the whole section, under its rows. */
export function Note({ children }: { children: ReactNode }) {
  return <p className="m-0 text-(length:--mc-text-sm) leading-snug text-muted">{children}</p>;
}
