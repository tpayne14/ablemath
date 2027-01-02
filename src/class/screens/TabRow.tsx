/**
 * A row of places to go to, with a marker that slides to the one shown: the class area's bar, and a class's own pages. It
 * scrolls sideways where they don't all fit, fading at the ends that have more, and the one shown is brought into sight.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { FOCUS_RING, ICON, TARGET, TRANSITION } from "../../ui/base/styles";
import { Thumb } from "../../ui/base/Thumb";
import { useScrollEdges } from "../../ui/shell/useScrollEdges";
import type { Route } from "../logic/router";
import { Go } from "./ui";

export interface RowTab {
  key: string;
  to: Route;
  label: string;
  /** Its name when the words alone don't say enough; it starts with them. */
  name?: string;
  icon?: ReactNode;
  /** One is on its own page ("page"), or on a page under it ("true"). */
  current?: "page" | "true" | false;
}

const TAB = `relative isolate inline-flex shrink-0 items-center gap-2 rounded-(--mc-radius) px-3 font-medium whitespace-nowrap text-muted no-underline @max-[48rem]:px-1.5 hover:text-fg not-aria-[current]:hover:bg-surface-2 aria-[current]:font-semibold aria-[current]:text-fg ${TARGET} ${TRANSITION} ${FOCUS_RING}`;
const LINE =
  "after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-full after:bg-accent @max-[48rem]:after:inset-x-1.5";

export function TabRow({
  tabs,
  group,
  look = "filled",
  className = "",
}: {
  tabs: readonly RowTab[];
  /** The same for every row that is this one, and for no other: what its marker slides within. */
  group: string;
  /** `filled`: the marker is a fill with a line under it. `line`: the line alone, for a row under another. */
  look?: "filled" | "line";
  className?: string;
}) {
  const row = useRef<HTMLUListElement>(null);
  useScrollEdges(row);
  const here = tabs.find((t) => t.current)?.key;
  useEffect(() => {
    row.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [here]);
  return (
    <ul
      ref={row}
      className={`mc-scroll-fade m-0 flex list-none gap-(--mc-size-gap) overflow-x-auto p-0 [scrollbar-width:none] @max-[48rem]:-mx-[min(1rem,4vw)] @max-[48rem]:px-[min(1rem,4vw)] ${className}`}
    >
      {tabs.map((tab) => (
        <li key={tab.key} className="flex shrink-0">
          <Go to={tab.to} className={TAB} label={tab.name} current={tab.current || false}>
            {tab.current ? (
              <Thumb
                group={group}
                className={`inset-0 rounded-(--mc-radius) ${look === "filled" ? "bg-selected" : ""} ${LINE}`}
              />
            ) : null}
            {tab.icon ? (
              <span aria-hidden="true" className={`${ICON} @max-[48rem]:hidden`}>
                {tab.icon}
              </span>
            ) : null}
            {tab.label}
          </Go>
        </li>
      ))}
    </ul>
  );
}
