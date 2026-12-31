/**
 * A class of one's own, moved into a school one belongs to (docs/tiers-plan.md): by its teacher, once the school has a
 * license. Its students, their work, supports and goals go with it, and the school then holds them.
 */
import { useState } from "react";
import type { MeBody } from "../../../shared/auth";
import type { ClassBody } from "../../../shared/classes";
import { Button } from "../../ui/base";
import { api } from "../logic/endpoints";
import { navigate } from "../logic/router";
import { refreshMe } from "../logic/session";
import { isOwnSpace, schoolsToMoveTo } from "../logic/tiers";
import { focusHeading } from "./focus";
import { Hint } from "./goals/fields";
import { useAction, type Loaded } from "./hooks";
import { setNotice } from "./notice";
import { Confirm, Select, STACK, WRAP } from "./ui";

export function MoveClass({ me, c, loaded }: { me: MeBody; c: ClassBody; loaded: Loaded<ClassBody> }) {
  const schools = schoolsToMoveTo(me);
  const [chosen, setChosen] = useState("");
  const [asking, setAsking] = useState(false);
  const action = useAction();
  if (c.role !== "teacher" || !isOwnSpace(me, c.organizationId) || !schools.length) return null;
  const school = schools.find((o) => o.id === chosen) ?? schools[0]!;
  return (
    <section aria-labelledby="move-heading" className={`${STACK} w-full min-w-0`}>
      <h2 id="move-heading" className="m-0 text-(length:--mc-text-lg)">
        Move to a school
      </h2>
      <Hint context={{ kind: "mode", mode: "moveClass" }} />
      <p className={`m-0 ${WRAP}`}>This class is your own. You can move it into a school you belong to.</p>
      {schools.length > 1 ? (
        <Select
          label="School"
          value={school.id}
          onChange={setChosen}
          options={schools.map((o) => ({ value: o.id, label: o.name }))}
        />
      ) : null}
      <Button aria-haspopup="dialog" onClick={() => setAsking(true)} className={`max-w-full ${WRAP}`}>
        Move into {school.name}
      </Button>
      {asking ? (
        <Confirm
          heading="Move this class into the school?"
          confirm="Move the class"
          keep="Keep it mine"
          busy={action.busy}
          failure={action.failure}
          onClose={() => {
            setAsking(false);
            action.clear();
          }}
          onConfirm={() =>
            void action.run(async () => {
              await api.moveClass(c.id, school.id);
              await refreshMe();
              await loaded.reload();
              setAsking(false);
              setNotice(`${c.name} is now in ${school.name}.`);
              navigate({ name: "students", classId: c.id });
              focusHeading();
            })
          }
        >
          <p className={WRAP}>
            {c.name} moves to {school.name}, with its students, their work, supports and goals. The school then holds
            those records, and its admins can read them. A co-teacher who doesn't belong to the school loses the class.
            It can't be moved back.
          </p>
        </Confirm>
      ) : null}
    </section>
  );
}
