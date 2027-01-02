/** A person, wherever one is shown in the class area: their initials, their name and what else is known. */
import type { ReactNode } from "react";
import { initials } from "./initials";
import { WRAP } from "./ui";

const FILLED = "bg-accent bg-(image:--mc-accent-fill) text-accent-fg";
const LOOKS = {
  /** One's own, in the bar. */
  bar: `size-8 text-(length:--mc-text-sm) ${FILLED}`,
  large: `size-12 text-(length:--mc-text-lg) ${FILLED}`,
  /** Anyone's, in a list. */
  soft: "size-9 bg-selected text-(length:--mc-text-sm) text-accent",
} as const;

/**
 * A person, as the first letters of their name in a circle. Drawn only (the letters are no text of the page): their name
 * is beside it, or its button says what it is for.
 */
export function Initials({ name, look = "bar" }: { name: string; look?: "bar" | "large" | "soft" }) {
  return (
    <span
      aria-hidden="true"
      data-initials={initials(name)}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold before:content-[attr(data-initials)] ${LOOKS[look]}`}
    />
  );
}

/** Their initials, their name, and under it what else is known, one line each. */
export function Person({ name, children }: { name: string; children?: ReactNode }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Initials name={name} look="soft" />
      <span className={`flex flex-col leading-snug ${WRAP}`}>
        <span className="font-semibold">{name}</span>
        {children}
      </span>
    </span>
  );
}

/** The row a person is on, with what can be done about them at its end. */
export const PERSON_ROW =
  "flex min-w-0 items-center justify-between gap-2 rounded-(--mc-radius-lg) border border-solid border-line bg-raised py-2 ps-3 pe-2 shadow-(--mc-shadow-card)";

/** A line under a person's name. */
export const UNDER_NAME = "text-(length:--mc-text-sm) text-muted";
