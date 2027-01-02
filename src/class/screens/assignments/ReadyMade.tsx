/** "Ready-made sets": the drafts, each to add to one's own assignments. */
import { Plus } from "lucide-react";
import { useState } from "react";
import type { MeBody } from "../../../../shared/auth";
import { Button, Dialog } from "../../../ui/base";
import { addReadyMade } from "../../logic/assignments/addReadyMade";
import { ALGEBRA_SET } from "../../logic/assignments/algebraSet";
import { useAction } from "../hooks";
import { Problem, Select, WRAP } from "../ui";

export function ReadyMade({ me, onAdded, onClose }: { me: MeBody; onAdded(title: string): void; onClose(): void }) {
  const [place, setPlace] = useState(me.organizations[0]?.id ?? "");
  const action = useAction();
  return (
    <Dialog open title="Ready-made sets" onClose={onClose}>
      <div className={`flex flex-col tgap-3 ${WRAP}`}>
        <p className="m-0 leading-snug text-muted">
          Algebra 1. These are drafts: check every question and answer before you use one with students.
        </p>
        {me.organizations.length > 1 ? (
          <Select
            label="Where it belongs"
            value={place}
            onChange={setPlace}
            options={me.organizations.map((o) => ({ value: o.id, label: o.name }))}
          />
        ) : null}
        <Problem failure={action.failure} />
        <ul className="mc-rows m-0 w-full list-none p-0" aria-label="Ready-made assignments">
          {ALGEBRA_SET.map((ready) => (
            <li key={ready.id} className="flex flex-wrap items-center justify-between tgap-x-4 tgap-y-2 py-2.5">
              <span className={`flex flex-[1_1_12rem] flex-col leading-snug ${WRAP}`}>
                <span className="font-semibold">{ready.title}</span>
                <span className="text-(length:--mc-text-sm) text-muted">{ready.questions.length} questions</span>
              </span>
              <Button
                icon={<Plus size={18} />}
                aria-disabled={action.busy}
                onClick={() =>
                  void action.run(async () => {
                    await addReadyMade(me.user.id, place, ready);
                    onAdded(ready.title);
                  })
                }
              >
                Add<span className="sr-only"> {ready.title}</span>
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}
