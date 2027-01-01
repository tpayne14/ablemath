import {
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  type ComponentPropsWithRef,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { CloseButton } from "./CloseButton";
import { focusIfConnected, setRef } from "./behaviour";
import { FOCUS_RING } from "./styles";

export type DrawerProps = Omit<
  ComponentPropsWithRef<"aside">,
  "title" | "children" | "aria-label" | "aria-labelledby" | "role"
> & {
  /** Shown or not. The drawer never closes itself: it asks with `onClose`, and the owner sets this. */
  open: boolean;
  /** Called when someone asks to close it: Close, or Escape while focus is in it. */
  onClose: () => void;
  /** The visible title, and the drawer's name (aria-labelledby): "Board as a list". Required. */
  title: string;
  /** Something short after the title, like the prototype's "Example class" tag. Part of the name. */
  titleExtra?: ReactNode;
  /** What's in the drawer. Scrolls; the title and Close stay put. */
  children?: ReactNode;
  /**
   * A floating panel instead of a full-height drawer (Track Q, Q5): `--mc-radius-lg` all round, 8 px in from the end
   * edge, as tall as its content up to the space the shell leaves it (`floatingClassName` sets where), and over the
   * board without moving anything. The shell uses it for the Board panel; a portrait phone keeps the drawer.
   */
  floating?: boolean;
  /** Where a floating panel sits and how tall it can be (classes). Ignored unless `floating`. */
  floatingClassName?: string;
  /** Something between the title and Close, such as tabs. */
  headerExtra?: ReactNode;
  /** Which side it opens on: the end (right in English, left in right-to-left languages) by default. */
  side?: "start" | "end";
  /** What gets focus on opening (a list item to pick up from). Otherwise the title. */
  initialFocus?: RefObject<HTMLElement | null>;
  /** Where focus goes on closing. Otherwise back to whatever had it when the drawer opened. */
  returnFocus?: RefObject<HTMLElement | null>;
  /** Classes for the scrolling content; `className` goes on the drawer itself. */
  bodyClassName?: string;
  // Hyphenated props escape TypeScript's excess-property check, so refused by name: the title is the name.
  "aria-label"?: never;
  "aria-labelledby"?: never;
};

/**
 * A side panel over the board, like the prototype's Board as a list and class view (docs/design-system.md,
 * section 9).
 *
 * Not modal, as in the prototype: the board stays usable beside it (picking an object in the list selects
 * it on the board and moves focus there), so there's no focus trap, no dimmed page and no scroll lock. It's
 * an `<aside>` (a complementary landmark) named by its title, so a screen reader can find it again from
 * the landmarks list once focus has left. Focus moves in on opening (to `initialFocus`, else the title,
 * which reads its name, as the prototype does); Escape closes it while focus is inside; and on closing,
 * focus goes back to the opener (or `returnFocus`), but only if it was in the drawer or lost: never pulled
 * back from the board, where the student may have moved it on purpose. The opener should say it's open
 * with aria-expanded, as the prototype's List and Class buttons do.
 *
 * Looks: full height of the positioned area it's in (`absolute`; the shell puts it under the top bar),
 * 24rem wide or the whole width if that's less, on `bg` with a `line` divider on its inner edge and
 * --mc-shadow, on the drawer layer (--mc-z-drawer). The title is --mc-text-lg strong beside the Close X. A full-height
 * one slides in from its side and back out; a floating one grows out of the button that opened it (`data-anim`,
 * motion.ts). Reduce motion makes both instant.
 */
export function Drawer(props: DrawerProps) {
  if (!props.open) return null;
  return <OpenDrawer {...props} />;
}

function OpenDrawer(props: DrawerProps) {
  const {
    open: _open,
    onClose,
    title,
    titleExtra,
    children,
    side = "end",
    floating = false,
    floatingClassName = "",
    headerExtra,
    initialFocus,
    returnFocus,
    bodyClassName = "",
    className = "",
    id: givenId,
    ref,
    onKeyDown,
    ...rest
  } = props;
  const generatedId = useId();
  const id = givenId ?? generatedId;
  const titleId = `${id}-title`;
  const drawer = useRef<HTMLElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const focusInitial = useEffectEvent(() => {
    if (!focusIfConnected(initialFocus?.current)) heading.current?.focus();
  });
  const focusTarget = useEffectEvent(() => returnFocus?.current);

  useEffect(() => {
    const el = drawer.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    focusInitial();
    return () => {
      // By now the drawer has left the page, so focus that was in it is on <body>.
      const now = document.activeElement;
      const lost = !now || now === document.body || Boolean(el?.contains(now));
      if (lost && !focusIfConnected(focusTarget())) focusIfConnected(opener);
    };
  }, []);

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || event.key !== "Escape") return;
    event.preventDefault();
    // So Escape doesn't also leave focus in place, or close something under the drawer.
    event.stopPropagation();
    onClose();
  };

  const edge = floating
    ? `${side === "end" ? "end-2" : "start-2"} rounded-(--mc-radius-lg) border border-solid ${floatingClassName}`
    : side === "end"
      ? "end-0 border-0 border-s border-solid"
      : "start-0 border-0 border-e border-solid";
  return (
    // Escape is handled on the drawer for everything inside it.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <aside
      {...rest}
      ref={(el: HTMLElement | null) => {
        drawer.current = el;
        setRef(ref, el);
      }}
      id={id}
      data-anim={floating ? "pop" : side === "end" ? "sheet-end" : "sheet-start"}
      aria-labelledby={titleId}
      onKeyDown={handleKeyDown}
      className={[
        "mc-popup absolute z-(--mc-z-drawer) box-border flex flex-col",
        floating ? "w-[min(22rem,calc(100%-1rem))]" : "inset-y-0 w-[min(24rem,100%)]",
        edge,
        "border-line bg-raised shadow-(--mc-shadow)",
        "font-sans text-(length:--mc-text-base) leading-(--mc-leading) text-fg",
        className,
      ].join(" ")}
    >
      {/* The title with a quiet note after it, a quiet X, and a hairline under them. */}
      <div className="@container shrink-0 border-0 border-b border-solid border-line">
        <div
          className={`flex items-center gap-[max(0.5rem,var(--mc-size-gap))] pe-2 ${floating ? "py-2 ps-4" : "py-3 ps-5"} ${headerExtra ? "flex-wrap" : ""}`}
        >
          <h2
            ref={heading}
            id={titleId}
            tabIndex={-1}
            className={`m-0 ${headerExtra ? "shrink-0" : "me-auto min-w-0"} flex items-baseline gap-2 text-(length:--mc-text-lg) leading-tight font-bold tracking-title ${FOCUS_RING}`}
          >
            {title}
            {titleExtra ? (
              <>
                {" "}
                <span className="text-(length:--mc-text-sm) font-normal text-muted">{titleExtra}</span>
              </>
            ) : null}
          </h2>
          {/* Where they don't all fit on a line (large text), the tabs take the next one and the X stays by the title. */}
          {headerExtra ? <div className="@max-[20rem]:order-last @max-[20rem]:basis-full">{headerExtra}</div> : null}
          <CloseButton onClick={onClose} className={headerExtra ? "ms-auto" : ""} />
        </div>
      </div>
      <div className={`min-h-0 flex-1 overflow-y-auto ${bodyClassName || "p-5"}`}>{children}</div>
    </aside>
  );
}
