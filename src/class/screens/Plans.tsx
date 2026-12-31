/** /plans: the three tiers and their prices. It asks the server nothing. */
import { CLASSES_ON } from "../../classesOn";
import { ShellKeyHint } from "../../ui/shell/KeyHint";
import { SCHOOL_LICENSE_MAILTO } from "../logic/billing";
import { Subscribe } from "./Billing";
import { PLANS } from "./planWords";
import { Go, LINK, PRIMARY_LINK, Screen, STACK, WRAP } from "./ui";

const CARD = `flex flex-col items-start gap-2 rounded-(--mc-radius) border-(length:--mc-border-width) border-solid border-line p-3`;

function Tier({
  id,
  name,
  price,
  points,
  note,
  children,
}: {
  id: string;
  name: string;
  price: string;
  points: readonly string[];
  note?: string;
  children?: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={CARD}>
      <h2 id={id} className={`m-0 text-(length:--mc-text-lg) ${WRAP}`}>
        {name}
      </h2>
      <p className={`m-0 font-bold ${WRAP}`}>{price}</p>
      <ul className={`m-0 flex list-disc flex-col gap-1 pl-6 ${WRAP}`}>
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
      {note ? <p className={`m-0 ${WRAP}`}>{note}</p> : null}
      {children}
    </section>
  );
}

export function Plans() {
  return (
    <Screen heading={PLANS.heading}>
      <div className="min-w-0 [&>p]:mx-0 [&>p]:w-full">
        <ShellKeyHint context={{ kind: "mode", mode: "plans" }} />
      </div>
      <p className={`m-0 ${WRAP}`}>{PLANS.intro}</p>
      <Tier id="plan-free" {...PLANS.free} />
      <Tier id="plan-educator" {...PLANS.educator} note={PLANS.educator.trial}>
        <div className={`${STACK} items-stretch!`}>
          <Subscribe />
          {/* Off until classes are switched on: there is no server to sign in to. */}
          {CLASSES_ON ? (
            <Go to={{ name: "classes" }} className={LINK}>
              {PLANS.startTrial}
            </Go>
          ) : null}
        </div>
      </Tier>
      <Tier id="plan-school" {...PLANS.school}>
        <a href={SCHOOL_LICENSE_MAILTO} className={PRIMARY_LINK}>
          {PLANS.ask}
        </a>
      </Tier>
      <p className="m-0">
        <Go to={{ name: "about-for-schools" }}>What AbleMath stores and who can see it</Go>
      </p>
    </Screen>
  );
}
