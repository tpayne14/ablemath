import { ChevronRight } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";
import { motionOn, ms } from "./motion";
import { FOCUS_RING, TARGET, TRANSITION } from "./styles";

export interface SectionProps {
  /** The section's name, always shown. */
  title: string;
  /** Open or closed. Controlled: the section only asks for a change, through `onOpenChange`. */
  open: boolean;
  onOpenChange(open: boolean): void;
  children: ReactNode;
  /** The id of the section's body (the header's `aria-controls`). */
  id?: string;
  className?: string;
}

/**
 * A collapsible section of a panel (docs/design-system.md, section 9): a hairline above, then a header button the
 * full width of the panel holding the title and a chevron, and under it the content. The header is the one control:
 * `aria-expanded`, Enter or Space toggles. A closed section's content is not on the page, so nothing in it is
 * reached by Tab, by a screen reader or by switch scanning until it is opened. It opens the room it needs and closes it
 * again (`data-anim="collapse"`), and the chevron turns.
 */
export function Section({ title, open, onOpenChange, children, id, className = "" }: SectionProps) {
  const made = useId();
  const bodyId = id ?? `${made}-body`;
  const section = useRef<HTMLElement>(null);
  /** Opened by a press, near the foot of a panel that scrolls: what was opened comes into view, once it has its room. */
  const bringIntoView = () =>
    setTimeout(
      () => section.current?.scrollIntoView?.({ block: "nearest", behavior: motionOn() ? "smooth" : "auto" }),
      motionOn() ? ms("--mc-duration") + 20 : 0,
    );
  return (
    <section ref={section} className={`flex min-w-0 flex-col border-0 border-t border-solid border-line ${className}`}>
      <h3 className="m-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? bodyId : undefined}
          onClick={() => {
            onOpenChange(!open);
            if (!open) bringIntoView();
          }}
          className={`flex w-full cursor-pointer items-center justify-between gap-2 border-0 bg-transparent px-5 py-1 text-start font-sans text-(length:--mc-text-base) font-bold text-fg hover:bg-surface ${TARGET} ${TRANSITION} ${FOCUS_RING} focus-visible:-outline-offset-(--mc-focus-width)`}
        >
          <span>{title}</span>
          <ChevronRight
            size={18}
            aria-hidden="true"
            className={`shrink-0 text-muted transition-[rotate] duration-(--mc-duration) ease-(--mc-ease) ${open ? "rotate-90" : "rtl:rotate-180"}`}
          />
        </button>
      </h3>
      {open ? (
        <div
          id={bodyId}
          data-anim="collapse"
          className="flex min-w-0 flex-col gap-3 px-5 pt-1 pb-4 [&>button]:self-start"
        >
          {children}
        </div>
      ) : null}
    </section>
  );
}
