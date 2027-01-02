/** On the class list: how long the free trial still runs, or that one's own access has ended. */
import { useEffect } from "react";
import type { MeBody } from "../../../shared/auth";
import { refreshMe } from "../logic/session";
import { ownAccessEnded, trialDaysLeft } from "../logic/tiers";
import { endedWords, PLANS, trialWords } from "./planWords";
import { Banner, Go, PRIMARY_LINK } from "./ui";
import { day } from "./words";

export function TierNotice({ me }: { me: MeBody }) {
  const days = trialDaysLeft(me);
  const ended = ownAccessEnded(me);
  if (days !== null)
    return (
      <Banner tone="info" actions={<Go to={{ name: "plans" }}>See plans</Go>}>
        {trialWords(days)}
      </Banner>
    );
  if (!ended) return null;
  return (
    <Banner
      tone="locked"
      actions={
        <Go to={{ name: "plans" }} className={PRIMARY_LINK}>
          {PLANS.subscribe}
        </Go>
      }
    >
      {endedWords(day(ended))}
    </Banner>
  );
}

/** Back from paying (/class?billing=done): the license arrives a moment later, so who one is gets asked again. */
export function PaidNotice() {
  useEffect(() => {
    const later = [2000, 8000].map((ms) => window.setTimeout(() => void refreshMe(), ms));
    return () => later.forEach((t) => window.clearTimeout(t));
  }, []);
  return (
    <div className="mb-4">
      <Banner tone="done" role="status">
        Thanks — your plan starts in a moment.
      </Banner>
    </div>
  );
}
