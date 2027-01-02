/** The few pieces every class screen uses (docs/design-system.md). */
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { CircleCheck, Info, Lock, TriangleAlert } from "lucide-react";
import { announce } from "../../a11y/announcer";
import { Button, Dialog } from "../../ui/base";
import { FIELD, FOCUS_RING, ICON, TARGET, TRANSITION } from "../../ui/base/styles";
import { inDemo, navigate, pathOf, type Route } from "../logic/router";
import type { Failure } from "../logic/api";
import { setNotice, useNotice } from "./notice";
import { FAILURES } from "./words";

export const LINK = `inline-flex items-center gap-2 rounded-(--mc-radius) px-2.5 font-medium text-accent underline decoration-[color-mix(in_srgb,currentColor_35%,transparent)] underline-offset-[0.22em] hover:bg-selected hover:decoration-current aria-[current=page]:bg-selected aria-[current=page]:font-bold aria-[current=page]:decoration-current [overflow-wrap:anywhere] ${TARGET} ${TRANSITION} ${FOCUS_RING}`;
/** A link that stands where a quiet button would ("Cancel" beside Save). */
export const QUIET_LINK = `inline-flex items-center justify-center gap-2 rounded-(--mc-radius) px-4 font-medium text-fg no-underline hover:bg-control-hover ${TARGET} ${TRANSITION} ${FOCUS_RING}`;
/** A link that looks like an ordinary button. */
export const CONTROL_LINK = `inline-flex items-center justify-center gap-2 rounded-(--mc-radius) bg-control px-4 font-medium text-fg no-underline hover:bg-control-hover ${TARGET} ${TRANSITION} ${FOCUS_RING}`;
export const PRIMARY_LINK = `inline-flex items-center justify-center gap-2 rounded-(--mc-radius) bg-accent bg-(image:--mc-accent-fill) px-4 font-medium text-accent-fg no-underline shadow-(--mc-shadow-sm) hover:bg-none hover:bg-accent-strong active:scale-(--mc-press) ${TARGET} ${TRANSITION} ${FOCUS_RING}`;
export const LIST = "m-0 flex list-none flex-col gap-(--mc-size-gap) p-0";
export const ROW =
  "flex flex-wrap items-center justify-between gap-(--mc-size-gap) rounded-(--mc-radius-lg) border border-solid border-line bg-raised px-4 py-3 shadow-(--mc-shadow-card)";
/** A white card on the page. The room round what is in it follows a narrow screen, not only the text's size. */
export const CARD_LOOK =
  "min-w-0 rounded-(--mc-radius-lg) border border-solid border-line bg-raised shadow-(--mc-shadow-card)";
export const CARD = `${CARD_LOOK} p-[min(1.25rem,5vw)]`;
export const STACK = "flex flex-col items-start tgap-4";
export const WRAP = "min-w-0 [overflow-wrap:anywhere]";
export const CHECK = "flex items-center gap-3 " + TARGET;
export const CHECKBOX = "size-6 shrink-0";

/** A link to another class screen: a real link (it can be opened in a new tab), moved to without reloading. */
export function Go({
  to,
  className = LINK,
  children,
  current,
  label,
}: {
  to: Route;
  className?: string;
  children: ReactNode;
  /** It leads to the page one is on ("page"), or to the part of the site it is in ("true"). */
  current?: boolean | "page" | "true";
  /** A name for the link when its words alone don't say enough ("Open Fractions"); it starts with them. */
  label?: string;
}) {
  return (
    <a
      href={pathOf(to)}
      aria-label={label}
      className={className}
      aria-current={current === true ? "page" : current || undefined}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}

/** Whether anything has been pressed since this page was loaded: until then no one is looking for where the focus is. */
let touched = false;
if (typeof window !== "undefined")
  for (const event of ["pointerdown", "keydown"] as const)
    window.addEventListener(event, () => (touched = true), { capture: true, once: true });

/**
 * A screen with its heading. Once the heading is known (`title` isn't null) focus moves to it, so it is read out, and
 * the page takes its name. `notice`: what just happened, shown and read out. `actions`: what is done most here, at the
 * end of the heading's line.
 */
export function Screen({
  heading: title,
  page,
  children,
  notice,
  actions,
}: {
  heading: string | null;
  /** Which part of the thing named this is ("Students"): read with the heading, and in the page's name. */
  page?: string;
  children?: ReactNode;
  notice?: string;
  actions?: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const focused = useRef(false);
  // What just happened on the screen before, shown here once.
  const [carried] = useState(() => useNotice.getState().text);
  useEffect(() => setNotice(""), []);
  const said = notice || carried;
  useEffect(() => {
    if (title === null) return;
    document.title = `${page ? `${page}: ` : ""}${title} · ${inDemo() ? "Demo · " : ""}AbleMath`;
    if (focused.current || !heading.current) return;
    focused.current = true;
    // On the first page someone opens the heading has the focus without its mark (index.css).
    heading.current.toggleAttribute("data-quiet", !touched);
    heading.current.focus();
  }, [title, page]);
  useEffect(() => {
    if (said) announce(said);
  }, [said]);
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between tgap-x-4 tgap-y-3">
        <h1
          ref={heading}
          tabIndex={-1}
          aria-label={title !== null && page ? `${title}: ${page}` : undefined}
          className={`m-0 text-(length:--mc-text-xl) leading-tight font-bold tracking-title ${WRAP} ${title === null ? "sr-only" : ""}`}
        >
          {title ?? "Loading…"}
        </h1>
        {title === null ? null : actions}
      </div>
      {title === null ? <Loading /> : null}
      {said ? (
        <div className="mb-4" data-anim="collapse">
          <Banner tone="done" role="note">
            {said}
          </Banner>
        </div>
      ) : null}
      <div className="flex flex-col tgap-3">{children}</div>
    </>
  );
}

/**
 * The shape of a page that is on its way: its heading and a few rows. It waits a moment before it shows, so a page that
 * comes at once doesn't flash. Drawn only; "Loading…" is there for screen readers.
 */
export function Loading({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-hidden="true" className="mc-loading flex flex-col tgap-3">
      <span className="h-8 w-56 max-w-full" />
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="h-16 w-full rounded-(--mc-radius-lg)!" />
      ))}
    </div>
  );
}

const TONES = {
  problem: {
    look: "bg-warn-bg border-[color-mix(in_srgb,var(--mc-warn)_35%,transparent)]",
    ink: "text-warn",
    icon: TriangleAlert,
  },
  locked: {
    look: "bg-warn-bg border-[color-mix(in_srgb,var(--mc-warn)_35%,transparent)]",
    ink: "text-warn",
    icon: Lock,
  },
  done: {
    look: "bg-ok-bg border-[color-mix(in_srgb,var(--mc-ok)_35%,transparent)]",
    ink: "text-ok",
    icon: CircleCheck,
  },
  info: { look: "bg-raised border-line", ink: "text-accent", icon: Info },
} as const;

/** Something to know, in the flow of a page: its picture and color say what kind, and what to do about it is at its end. */
export function Banner({
  tone,
  children,
  actions,
  role,
  id,
}: {
  tone: keyof typeof TONES;
  children: ReactNode;
  actions?: ReactNode;
  role?: "alert" | "note" | "status";
  /** The words' id, for a control that is off because of them. */
  id?: string;
}) {
  const { look, ink, icon: Icon } = TONES[tone];
  return (
    <div
      role={role}
      className={`flex flex-wrap items-center tgap-x-4 tgap-y-2 rounded-(--mc-radius-lg) border border-solid px-4 py-2.5 text-fg ${look}`}
    >
      <div className="flex min-w-0 flex-[1_1_16rem] items-start gap-3 py-1">
        <span aria-hidden="true" className={`${ICON} mt-[0.1em] ${ink}`}>
          <Icon />
        </span>
        <div id={id} className={`flex-1 ${WRAP}`}>
          {children}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap items-center tgap-2">{actions}</div> : null}
    </div>
  );
}

/**
 * What was just done on this page ("Renamed to Maya R."), seen and read out. Always on the page, empty or not, since a
 * screen reader only says what changes in a region it already knows.
 */
export function Said({ children }: { children: string }) {
  return (
    // No box of its own, so that an empty one leaves no gap in a column.
    <div role="status" className="contents">
      {children ? (
        <div data-anim="collapse">
          <Banner tone="done">{children}</Banner>
        </div>
      ) : null}
    </div>
  );
}

/** A part of a page on a card of its own: its heading, what is done most there at the end of its line, and its content. */
export function Card({
  heading: title,
  headingId,
  about,
  actions,
  children,
  className = "",
}: {
  heading: string;
  /** The heading's id, where something else is named by it. */
  headingId?: string;
  /** A sentence under the heading. */
  about?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const own = useId();
  const id = headingId ?? own;
  return (
    <section aria-labelledby={id} className={`flex flex-col tgap-3 ${CARD} ${className}`}>
      <div className="flex flex-wrap items-start justify-between tgap-x-4 tgap-y-2">
        <div className={WRAP}>
          {/* Focused when what had the focus in the card is gone (focus.ts). */}
          <h2
            id={id}
            tabIndex={-1}
            className={`m-0 text-(length:--mc-text-lg) leading-snug font-semibold ${FOCUS_RING}`}
          >
            {title}
          </h2>
          {about ? <p className="m-0 mt-0.5 leading-snug text-muted">{about}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center tgap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** Where a list would be when there is nothing in it: what it is for, and how to begin. */
export function Empty({ icon, children, action }: { icon: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center tgap-3 rounded-(--mc-radius-lg) border-2 border-dashed border-line px-5 py-10 text-center">
      <span
        aria-hidden="true"
        className="inline-flex size-12 items-center justify-center rounded-full bg-selected text-accent [&>svg]:size-6"
      >
        {icon}
      </span>
      <div className={`max-w-md ${WRAP}`}>{children}</div>
      {action}
    </div>
  );
}

/** A failure, in words, with a way to try again when there is one. */
export function Problem({ failure, onRetry }: { failure: Failure | null | undefined; onRetry?(): void }) {
  if (!failure) return null;
  return (
    <div data-anim="collapse">
      <Banner tone="problem" role="alert" actions={onRetry ? <Button onClick={onRetry}>Try again</Button> : null}>
        {FAILURES[failure]}
      </Banner>
    </div>
  );
}

/** A choice from a short list, with its name above it. */
export function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange(value: string): void;
  options: { value: string; label: string }[];
}) {
  const id = useId();
  return (
    <div className="flex w-full max-w-md flex-col gap-1.5">
      <label htmlFor={id} className="text-(length:--mc-text-sm) leading-tight font-medium text-fg">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`min-h-(--mc-size-target) w-full px-3 ${FIELD}`}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Asks before doing something that can't be undone, with what goes with it. No typing needed. */
export function Confirm({
  heading: title,
  confirm,
  keep = "Keep it",
  onConfirm,
  onClose,
  busy,
  children,
  failure,
  returnFocus,
}: {
  heading: string;
  returnFocus?: RefObject<HTMLElement | null>;
  /** The words on the button that does it. */
  confirm: string;
  keep?: string;
  onConfirm(): void;
  onClose(): void;
  busy?: boolean;
  children: ReactNode;
  failure?: Failure | null;
}) {
  return (
    <Dialog
      open
      title={title}
      returnFocus={returnFocus}
      onClose={onClose}
      footer={
        <>
          <Button variant="primary" onClick={onClose}>
            {keep}
          </Button>
          <Button variant="danger" onClick={onConfirm} aria-disabled={busy}>
            {confirm}
          </Button>
        </>
      }
    >
      <div className={WRAP}>{children}</div>
      <Problem failure={failure} />
    </Dialog>
  );
}

/**
 * A name, which can be long: the box wraps and grows rather than cutting it off (a browser without field-sizing
 * shows three lines and scrolls). Enter sends the form, as in a one-line field.
 */
export function NameField({
  label,
  hint,
  value,
  error,
  maxLength,
  inputMode,
  onChange,
  inline = false,
  after,
}: {
  label: string;
  hint?: string;
  value: string;
  error?: string;
  maxLength: number;
  /** "email" for an address: it wraps the same way, with the right keys on a phone. */
  inputMode?: "email";
  onChange(value: string): void;
  /** One of a list: its name beside it, rather than over it. */
  inline?: boolean;
  /** What goes with it, at the end of its line ("Remove"). */
  after?: ReactNode;
}) {
  const id = useId();
  const box = (
    <textarea
      id={id}
      data-text-entry=""
      rows={1}
      value={value}
      maxLength={maxLength}
      inputMode={inputMode}
      {...(inputMode === "email" && { autoCapitalize: "off", spellCheck: false, autoComplete: "off" })}
      aria-invalid={error ? true : undefined}
      aria-describedby={[error ? `${id}-error` : "", hint ? `${id}-hint` : ""].join(" ").trim() || undefined}
      onChange={(e) =>
        onChange(e.target.value.replace(inputMode === "email" ? /\s+/g : /[\r\n]+/g, inputMode === "email" ? "" : " "))
      }
      onKeyDown={(e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        e.currentTarget.form?.requestSubmit();
      }}
      className={`field-sizing-content min-h-(--mc-size-target) resize-none px-3 py-2 leading-(--mc-leading) aria-invalid:border-danger ${inline ? "min-w-0 flex-[1_1_6rem]" : "w-full"} ${FIELD}`}
    />
  );
  return (
    <div className={`flex w-full ${inline ? "flex-wrap items-center tgap-x-3 tgap-y-1.5" : "flex-col gap-1.5"}`}>
      <label
        htmlFor={id}
        className={`text-(length:--mc-text-sm) leading-tight font-medium text-fg ${inline ? "min-w-16 shrink-0" : ""}`}
      >
        {label}
      </label>
      {hint ? (
        <span id={`${id}-hint`} className="text-(length:--mc-text-sm) leading-snug text-muted">
          {hint}
        </span>
      ) : null}
      {box}
      {after}
      {error ? (
        <span id={`${id}-error`} className={`leading-snug text-danger ${inline ? "basis-full" : ""}`}>
          {error}
        </span>
      ) : null}
    </div>
  );
}
