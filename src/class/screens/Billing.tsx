/**
 * Paying: the choices under Individual Educator on the plans page, and what "Your account" offers someone whose own
 * space is paid for by card.
 */
import { useEffect, useState } from "react";
import { CLASSES_ON } from "../../classesOn";
import type { MeBody, ProvidersBody } from "../../../shared/auth";
import { Button } from "../../ui/base";
import { openBillingPortal, refundUnused, askToSubscribe, startCheckout, type Plan } from "../logic/billing";
import { api } from "../logic/endpoints";
import { todayFor } from "../logic/permissions";
import { schoolsToMoveTo } from "../logic/tiers";
import { useAction, useLoad } from "./hooks";
import { PLANS } from "./planWords";
import { CHECK, CHECKBOX, Go, LINK, Problem, STACK, WRAP } from "./ui";

/** Whether card payment is on, and who is asking. It asks only where classes are switched on. */
function usePayer() {
  const [payer, setPayer] = useState<{ site: ProvidersBody | null; me: MeBody | null } | null>(null);
  useEffect(() => {
    if (!CLASSES_ON) return;
    let gone = false;
    void Promise.all([api.providers().catch(() => null), api.me().catch(() => null)]).then(([site, me]) => {
      if (!gone) setPayer({ site, me });
    });
    return () => {
      gone = true;
    };
  }, []);
  return payer;
}

export function Subscribe() {
  const payer = usePayer();
  const [adult, setAdult] = useState(false);
  const [needsAdult, setNeedsAdult] = useState(false);
  const { busy, failure, run } = useAction();
  const me = payer?.me ?? null;
  const askAdult = !!me && !me.trial?.used;

  if (!payer?.site?.billing) {
    return (
      <>
        <Button variant="primary" aria-disabled={busy} onClick={() => void run(askToSubscribe)}>
          {PLANS.subscribe}
        </Button>
        <Problem failure={failure} />
      </>
    );
  }
  if (!me) {
    return (
      <Go to={{ name: "classes" }} className={LINK}>
        Sign in to subscribe
      </Go>
    );
  }
  const pay = (plan: Plan) => {
    if (askAdult && !adult) return setNeedsAdult(true);
    void run(() => startCheckout(plan, askAdult ? true : undefined));
  };
  return (
    <div role="group" aria-label="Subscribe" className={STACK}>
      {askAdult ? (
        <label className={CHECK}>
          <input
            type="checkbox"
            className={CHECKBOX}
            checked={adult}
            aria-describedby={needsAdult && !adult ? "adult-first" : undefined}
            onChange={(e) => setAdult(e.target.checked)}
          />
          I'm a teacher or tutor, 18 or older
        </label>
      ) : null}
      {needsAdult && !adult ? (
        <p id="adult-first" role="alert" className="m-0 font-bold">
          Tick the box first.
        </p>
      ) : null}
      <Button variant="primary" aria-disabled={busy} onClick={() => pay("yearly")}>
        Subscribe: $60 a year
      </Button>
      <Button aria-disabled={busy} onClick={() => pay("monthly")}>
        Subscribe: $7 a month
      </Button>
      <Problem failure={failure} />
    </div>
  );
}

/** Shown only to someone whose own space has a license paid by card. */
export function Payment({ me }: { me: MeBody }) {
  const own = me.organizations.find((o) => o.kind === "individual" && o.admin);
  const moved = schoolsToMoveTo(me).length > 0;
  const { data } = useLoad(`payment:${own?.id ?? ""}`, async () => {
    if (!own) return null;
    const { licenses } = await api.licenses(own.id);
    const card = licenses.filter((l) => l.source === "stripe");
    if (!card.length) return null;
    const paid = card.some((l) => l.endedAt === null && l.endsOn >= todayFor(Date.now()));
    // The refund is for one whose classes have all gone to a school, or ended.
    const refundable =
      paid && moved && !(await api.classes()).classes.some((c) => c.organizationId === own.id && c.status === "active");
    return { refundable };
  });
  const { busy, failure, run } = useAction();
  const [said, setSaid] = useState("");
  if (!data) return null;
  return (
    <div className={STACK}>
      <Button aria-disabled={busy} onClick={() => void run(openBillingPortal)}>
        Manage payment
      </Button>
      {data.refundable ? (
        <Button
          aria-disabled={busy}
          onClick={() =>
            void run(async () => {
              const { refunded } = await refundUnused();
              setSaid(refunded ? "The unused part is being refunded to your card." : "Nothing has been refunded yet.");
            })
          }
        >
          Refund the unused part
        </Button>
      ) : null}
      <p role="status" className={`m-0 ${WRAP}`}>
        {said}
      </p>
      {failure === "forbidden" || failure === "conflict" ? (
        <p role="alert" className={`m-0 ${WRAP}`}>
          No refund was made. You can ask for one once no open classes are left in your own space.
        </p>
      ) : (
        <Problem failure={failure} />
      )}
    </div>
  );
}
