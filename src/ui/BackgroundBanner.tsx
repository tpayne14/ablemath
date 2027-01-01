import { Lock, LockOpen } from "lucide-react";
import { announce } from "../a11y/announcer";
import { Button } from "./base";
import { NOTICE } from "./base/styles";

/**
 * Over the board while a teacher has the page's background unlocked (a template or a worksheet): what is going on, and
 * the one thing to do when finished, in sight and not only in the page menu where it was unlocked.
 */
export function BackgroundBanner({ onLock }: { onLock(): void }) {
  return (
    <section
      aria-label="Background"
      data-testid="background-banner"
      data-scan-region="reading"
      data-anim="drop"
      className={`mx-auto w-fit ${NOTICE}`}
    >
      <LockOpen size={18} aria-hidden="true" className="shrink-0 text-accent" />
      <span className="min-w-0 pe-1">The background is unlocked</span>
      <Button
        className="shrink-0 whitespace-nowrap"
        icon={<Lock size={18} />}
        onClick={() => {
          onLock();
          announce("Background locked");
        }}
      >
        Lock it
      </Button>
    </section>
  );
}
