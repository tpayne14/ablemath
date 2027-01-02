/** /class/copy: where a share link leads. Signed in by now; "Make my copy" copies the assignment and opens it. */
import { Copy } from "lucide-react";
import { useEffect, useState } from "react";
import type { MeBody } from "../../../../shared/auth";
import { Button } from "../../../ui/base";
import { api } from "../../logic/endpoints";
import { failureOf } from "../../logic/api";
import { navigate } from "../../logic/router";
import { forgetShareLink, sharedToken, takeShareLink } from "../../logic/shareLink";
import { useAction } from "../hooks";
import { Banner, CARD, Go, Problem, Screen, Select, WRAP } from "../ui";

export function SharedCopy({ me }: { me: MeBody }) {
  const [token, setToken] = useState(sharedToken);
  const [place, setPlace] = useState(me.organizations[0]?.id ?? "");
  const [dead, setDead] = useState(false);
  const action = useAction();
  const { clear } = action;
  // Another link pasted into this tab.
  useEffect(() => {
    const again = () => {
      takeShareLink();
      setToken(sharedToken());
      setDead(false);
      clear();
    };
    window.addEventListener("hashchange", again);
    return () => window.removeEventListener("hashchange", again);
  }, [clear]);

  const make = () =>
    void action.run(async () => {
      try {
        const { id } = await api.copyShared(me.user.id, token!, place);
        forgetShareLink();
        navigate({ name: "assignment", assignmentId: id });
      } catch (caught) {
        if (failureOf(caught) !== "not_found") throw caught;
        forgetShareLink();
        setDead(true);
      }
    });

  const usable = token !== null && token !== "unreadable" && !dead;
  return (
    <Screen heading="Copy a shared assignment">
      {dead ? (
        <Banner tone="problem" role="alert">
          This link doesn't work. Its owner may have stopped sharing it. Ask them for a new one.
        </Banner>
      ) : token === "unreadable" ? (
        <Banner tone="problem" role="alert">
          That link isn't complete. Copy the whole link and open it again.
        </Banner>
      ) : token === null ? (
        <Banner tone="info">Open the share link you were sent to get your copy.</Banner>
      ) : null}
      {usable ? (
        <div className={`flex flex-col items-start tgap-4 ${CARD}`}>
          <p className={`m-0 leading-snug ${WRAP}`}>
            You get your own copy of the questions, answers and board. Changing it doesn't change theirs.
          </p>
          {me.organizations.length > 1 ? (
            <Select
              label="Where it belongs"
              value={place}
              onChange={setPlace}
              options={me.organizations.map((o) => ({ value: o.id, label: o.name }))}
            />
          ) : null}
          <span className="flex flex-wrap items-center tgap-x-4 tgap-y-2">
            <Button variant="primary" icon={<Copy size={18} />} aria-disabled={action.busy} onClick={make}>
              Make my copy
            </Button>
            <span role="status" className="text-muted">
              {action.busy ? "Making your copy…" : ""}
            </span>
          </span>
        </div>
      ) : null}
      <Problem failure={action.failure} />
      <span>
        <Go to={{ name: "assignments" }}>All assignments</Go>
      </span>
    </Screen>
  );
}
