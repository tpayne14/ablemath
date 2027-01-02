/**
 * The warnings before the yearly deletion (from 1 August, stronger in the last week), on the class list and on each
 * class that goes. It can be put away until tomorrow, never for good.
 */
import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import type { MeBody } from "../../../../shared/auth";
import type { ClassBody } from "../../../../shared/classes";
import { Button } from "../../../ui/base";
import { ICON } from "../../../ui/base/styles";
import { deletionWarning, hideWarning, warningHidden } from "../../logic/keeping";
import { Go, WRAP } from "../ui";
import { day } from "../words";
import { DownloadClass } from "./Download";
import { daysLeft, WARNING } from "./words";

/** With `c`, only for that class, with its download here; without, every class that goes, each with a link. */
export function YearEndWarning({ me, c }: { me: MeBody; c?: ClassBody }) {
  const [hidden, setHidden] = useState(() => warningHidden(me.user.id));
  const warning = deletionWarning(me);
  if (!warning || hidden || (c && !warning.classes.some((d) => d.classId === c.id))) return null;
  const heading = warning.lastWeek ? WARNING.last : WARNING.first;
  const hide = (
    <Button
      variant="quiet"
      onClick={() => {
        hideWarning(me.user.id);
        setHidden(true);
      }}
    >
      Hide for today
    </Button>
  );
  return (
    <section
      aria-label={heading}
      data-anim="collapse"
      className={`mb-2 flex gap-3 rounded-(--mc-radius-lg) border-solid bg-warn-bg px-4 py-3 ${warning.lastWeek ? "border-4 border-danger" : "border border-[color-mix(in_srgb,var(--mc-warn)_35%,transparent)]"}`}
    >
      <span aria-hidden="true" className={`${ICON} mt-1 self-start text-warn`}>
        <TriangleAlert />
      </span>
      <div className={`flex flex-1 flex-col items-start tgap-2 ${WRAP}`}>
        <h2 className="m-0 text-(length:--mc-text-lg) leading-snug font-semibold">{heading}</h2>
        <p className={`m-0 leading-snug ${warning.lastWeek ? "font-semibold" : ""}`}>
          {c ? "This class is" : "These classes are"} deleted on {day(warning.deleteOn)}, {daysLeft(warning.daysLeft)},
          with their work, goals and reports. Download what you need to keep.
        </p>
        {c ? null : (
          <ul className="m-0 -ms-2.5 flex list-none flex-wrap tgap-x-2 tgap-y-1 p-0">
            {warning.classes.map((d) => (
              <li key={d.classId}>
                <Go to={{ name: "class-settings", classId: d.classId }}>Download {d.name}</Go>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap tgap-2">
          {c ? <DownloadClass c={c} userId={me.user.id} /> : null}
          {hide}
        </div>
      </div>
    </section>
  );
}
