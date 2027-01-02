/** "Share a copy": makes the link, shows it once to be copied, and stops it. */
import { Copy, Link } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { announce } from "../../../a11y/announcer";
import { Button, Dialog } from "../../../ui/base";
import { FIELD } from "../../../ui/base/styles";
import { isShared, makeShareLink, stopSharing } from "../../logic/assignments/share";
import { useAction } from "../hooks";
import { Banner, Problem, WRAP } from "../ui";

const SHARE_WARNING =
  "Anyone with this link who has an AbleMath teacher account gets their own copy of the questions, answers and " +
  "board. Nothing about your students goes with it.";

function Sharing({
  userId,
  assignmentId,
  flush,
  onClose,
}: {
  userId: string;
  assignmentId: string;
  flush(): Promise<unknown>;
  onClose(): void;
}) {
  const [live, setLive] = useState<boolean | null>(null);
  const [link, setLink] = useState("");
  const [said, setSaid] = useState("");
  const action = useAction();
  const field = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const { run } = action;
  useEffect(() => void run(async () => setLive(await isShared(userId, assignmentId))), [run, userId, assignmentId]);
  const say = (words: string) => {
    setSaid(words);
    announce(words);
  };
  const make = () =>
    void run(async () => {
      // What is waiting to be saved goes first, so the copy has it.
      await flush();
      setLink(await makeShareLink(userId, assignmentId));
      setLive(true);
      say("Link made");
    });
  const stop = () =>
    void run(async () => {
      await stopSharing(userId, assignmentId);
      setLink("");
      setLive(false);
      say("Sharing stopped. The link no longer works.");
    });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      say("Link copied");
    } catch {
      field.current?.select();
      say("Couldn't copy by itself. The link is selected: copy it.");
    }
  };
  return (
    <Dialog open title="Share a copy" onClose={onClose}>
      <div className={`flex flex-col items-start tgap-3 leading-snug ${WRAP}`}>
        <p className="m-0">{SHARE_WARNING}</p>
        <p className="m-0">They get the assignment as it is when they open the link.</p>
        {link ? (
          <div data-anim="collapse" className="flex w-full flex-col gap-1.5">
            <label htmlFor={id} className="text-(length:--mc-text-sm) font-medium">
              Share link
            </label>
            <div className="flex flex-wrap items-start tgap-2">
              <textarea
                id={id}
                ref={field}
                readOnly
                rows={2}
                value={link}
                onFocus={(e) => e.currentTarget.select()}
                className={`field-sizing-content min-h-(--mc-size-target) min-w-0 flex-[1_1_14rem] resize-none break-all px-3 py-2 leading-(--mc-leading) ${FIELD}`}
              />
              <Button variant="primary" icon={<Copy size={18} />} onClick={() => void copy()}>
                Copy link
              </Button>
            </div>
            <p className="m-0 text-(length:--mc-text-sm) text-muted">Copy it now: it can't be shown again.</p>
          </div>
        ) : live ? (
          <p className="m-0 text-muted">
            A link is working. It can't be shown again; a new link takes its place, and the old one stops working.
          </p>
        ) : null}
        <span className="flex flex-wrap tgap-2">
          {live !== null && !link ? (
            <Button variant="primary" icon={<Link size={18} />} aria-disabled={action.busy} onClick={make}>
              {live ? "Make a new link" : "Make a link"}
            </Button>
          ) : null}
          {live ? (
            <Button aria-disabled={action.busy} onClick={stop}>
              Stop sharing
            </Button>
          ) : null}
        </span>
        {said ? (
          <div className="w-full" data-anim="collapse">
            <Banner tone="done">{said}</Banner>
          </div>
        ) : null}
        <Problem failure={action.failure} />
      </div>
    </Dialog>
  );
}

export function ShareCopy(props: { userId: string; assignmentId: string; flush(): Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button icon={<Link size={18} />} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        Share a copy
      </Button>
      {open ? <Sharing {...props} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
