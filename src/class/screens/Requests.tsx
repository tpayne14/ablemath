/** Case managers asking for a student: who may say yes does, here (the class's People tab and the admin page). */
import { useState } from "react";
import type { CaseloadBody } from "../../../shared/caseload";
import { Button } from "../../ui/base";
import { api } from "../logic/endpoints";
import { focusHeading } from "./focus";
import { useAction } from "./hooks";
import { Person, UNDER_NAME } from "./Person";
import { Card, Problem, Said } from "./ui";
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
    <div className="flex w-full flex-col tgap-3 empty:hidden">
      <Said>{said}</Said>
      <Problem failure={action.failure} />
      {requests.length ? (
        <Card heading="Case manager requests" headingId="requests-heading">
          <ul className="mc-rows m-0 w-full list-none p-0" aria-labelledby="requests-heading">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between tgap-x-6 tgap-y-3 py-3">
                <span className="min-w-0 flex-[1_1_18rem]">
                  <Person name={r.userName}>
                    <span className={UNDER_NAME}>{r.userEmail}</span>
                    <span>
                      Asks to be the case manager of <b className="font-semibold">{r.studentName}</b>
                    </span>
                  </Person>
                </span>
                <span className="flex flex-wrap gap-(--mc-size-gap)">
                  <Button variant="primary" aria-disabled={action.busy} onClick={() => answer(r, true)}>
                    Approve
                    <span className="sr-only">
                      {" "}
                      {r.userName} for {r.studentName}
                    </span>
                  </Button>
                  <Button variant="quiet" aria-disabled={action.busy} onClick={() => answer(r, false)}>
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
        </Card>
      ) : null}
    </div>
  );
}
