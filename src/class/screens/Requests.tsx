/** Case managers asking for a student: who may say yes does, here (the class's People tab and the admin page). */
import { useState } from "react";
import type { CaseloadBody } from "../../../shared/caseload";
import { Button } from "../../ui/base";
import { api } from "../logic/endpoints";
import { focusHeading } from "./focus";
import { useAction } from "./hooks";
import { LIST, Problem, ROW, STACK, WRAP } from "./ui";
import { sentence } from "./words";

export function Requests({
  requests,
  onAnswered,
}: {
  requests: CaseloadBody["toAnswer"];
  onAnswered(): Promise<unknown>;
}) {
  const [said, setSaid] = useState("");
  const action = useAction();
  const answer = (request: CaseloadBody["toAnswer"][number], yes: boolean) =>
    void action.run(async () => {
      await (yes ? api.approveRequest(request.id) : api.declineRequest(request.id));
      setSaid(
        yes
          ? sentence(`${request.userName} is now a case manager of ${request.studentName}`)
          : sentence(`You declined ${request.userName}'s request for ${request.studentName}`),
      );
      await onAnswered();
      focusHeading();
    });
  return (
    <div className={`${STACK} w-full`}>
      <p role="status" className="m-0 font-bold">
        {said}
      </p>
      <Problem failure={action.failure} />
      {requests.length ? (
        <section aria-labelledby="requests-heading" className={`${STACK} w-full`}>
          <h2 id="requests-heading" className="m-0 text-(length:--mc-text-lg)">
            Case manager requests
          </h2>
          <ul className={`${LIST} w-full`} aria-labelledby="requests-heading">
            {requests.map((r) => (
              <li key={r.id} className={ROW}>
                <span className={WRAP}>
                  <b>{r.userName}</b> ({r.userEmail}) asks to be the case manager of <b>{r.studentName}</b>
                </span>
                <span className="flex flex-wrap gap-(--mc-size-gap)">
                  <Button aria-disabled={action.busy} onClick={() => answer(r, true)}>
                    Approve
                    <span className="sr-only">
                      {" "}
                      {r.userName} for {r.studentName}
                    </span>
                  </Button>
                  <Button aria-disabled={action.busy} onClick={() => answer(r, false)}>
                    Decline
                    <span className="sr-only">
                      {" "}
                      {r.userName} for {r.studentName}
                    </span>
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
