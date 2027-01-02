import type { ReactNode } from "react";
import { GROUP } from "./sections";

/**
 * A part of a Details section, under a small title with what adds to it, or acts on all of it, at the title's end. An
 * empty one is just that line: "Points … + Add point" says there are none yet and how to make one.
 */
export function Group({
  heading,
  name,
  actions,
  children,
}: {
  heading: string;
  /** What screen readers call it, when that is more than the heading. */
  name?: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    // min-w-0: a fieldset is never narrower than its contents by default, which pushed it past the sidebar's edge.
    <fieldset className={`${GROUP} pt-3!`}>
      <legend className="sr-only">{name ?? heading}</legend>
      <div className="flex min-h-(--mc-size-target) flex-wrap items-center justify-between gap-x-2">
        <span aria-hidden="true" className="text-(length:--mc-text-sm) font-bold text-muted">
          {heading}
        </span>
        {actions ? <div className="-me-2.5 flex flex-wrap justify-end">{actions}</div> : null}
      </div>
      {children}
    </fieldset>
  );
}
