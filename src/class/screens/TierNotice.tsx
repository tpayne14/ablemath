/** On the class list: how long the free trial still runs, or that one's own access has ended. */
import { Lock } from "lucide-react";
import { useEffect } from "react";
import type { MeBody } from "../../../shared/auth";
import { refreshMe } from "../logic/session";
import { ownAccessEnded, trialDaysLeft } from "../logic/tiers";
import { endedWords, PLANS, trialWords } from "./planWords";
import { Go, LINK, PRIMARY_LINK, WRAP } from "./ui";
import { day } from "./words";

export function TierNotice({ me }: { me: MeBody }) {
  const days = trialDaysLeft(me);
  const ended = ownAccessEnded(me);
  if (days !== null)
    return (
      <p className={`m-0 text-muted ${WRAP}`}>
        {trialWords(days)}{" "}
        <Go to={{ name: "plans" }} className={LINK}>
          See plans
        </Go>
      </p>
    );
  if (!ended) return null;
  return (
    <div className="flex flex-col items-start gap-(--mc-size-gap) rounded-(--mc-radius) border-(length:--mc-border-width) border-solid border-border bg-warn-bg p-3">
      <p className={`m-0 flex items-start gap-2 ${WRAP}`}>
        <Lock size={20} aria-hidden="true" className="mt-1 shrink-0" />
        <span>{endedWords(day(ended))}</span>
      </p>
      <Go to={{ name: "plans" }} className={PRIMARY_LINK}>
        {PLANS.subscribe}
      </Go>
    </div>
  );
}

/** Back from paying (/class?billing=done): the license arrives a moment later, so who one is gets asked again. */
export function PaidNotice() {
  useEffect(() => {
    const later = [2000, 8000].map((ms) => window.setTimeout(() => void refreshMe(), ms));
    return () => later.forEach((t) => window.clearTimeout(t));
  }, []);
  return (
    <p role="status" className="m-0 mb-2 text-muted">
      Thanks — your plan starts in a moment.
    </p>
  );
}
