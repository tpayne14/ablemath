/**
 * What fills the screen while a board opens, and when it can't be opened: the same for a saved board, an assignment, a
 * student's work and a look at theirs. It waits a moment before it shows, so a board that is there at once doesn't flash.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { LiveRegions } from "../../a11y/LiveRegions";
import { LogoMark } from "../../ui/brand/Logo";
import { inDemo } from "../logic/router";
import { WRAP } from "./ui";

export function BoardDoor({
  heading,
  failed,
  children,
  back,
}: {
  heading: string;
  failed: boolean;
  /** What went wrong, and trying again. */
  children?: ReactNode;
  /** The way back to where the board was opened from. */
  back: ReactNode;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = `${heading} · ${inDemo() ? "Demo · " : ""}AbleMath`;
    title.current?.focus();
  }, [heading]);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-page p-4 font-sans text-(length:--mc-text-base) leading-(--mc-leading) text-fg">
      <div
        key={String(failed)}
        className={`flex w-full max-w-lg flex-col items-center tgap-4 text-center ${failed ? "mc-arrive" : "mc-door"}`}
      >
        <span aria-hidden="true" className={failed ? "" : "mc-breathe"}>
          <LogoMark size="3.5rem" />
        </span>
        <h1
          ref={title}
          tabIndex={-1}
          data-quiet=""
          className={`m-0 text-(length:--mc-text-xl) leading-tight font-bold tracking-title outline-none ${WRAP}`}
        >
          {heading}
        </h1>
        {children ? <div className={`flex w-full flex-col items-center tgap-4 ${WRAP}`}>{children}</div> : null}
        {back}
      </div>
      <LiveRegions />
    </main>
  );
}
