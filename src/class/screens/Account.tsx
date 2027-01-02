/** Who is signed in, behind their initials at the end of the bar: their account, what they pay, and signing out. */
import { LogOut, MonitorSmartphone, Trash2 } from "lucide-react";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import type { MeBody } from "../../../shared/auth";
import { Button, Dialog } from "../../ui/base";
import { FOCUS_RING, ICON, TARGET, TRANSITION } from "../../ui/base/styles";
import { classesImIn, studentOnly } from "../logic/account";
import { namesFor } from "../logic/boards/device";
import { waitingBoards } from "../logic/boards/outbox";
import { currentPath, subscribe } from "../logic/router";
import { signOut } from "../logic/session";
import { Payment } from "./Billing";
import { useAction } from "./hooks";
import { initials } from "./initials";
import { Banner, Go, Problem, WRAP } from "./ui";

/**
 * A person, as the first letters of their name in a circle. Drawn only (the letters are no text of the page): their name
 * is beside it, or its button says what it is for.
 */
export function Initials({ name, large = false }: { name: string; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-initials={initials(name)}
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-accent bg-(image:--mc-accent-fill) font-semibold text-accent-fg before:content-[attr(data-initials)] ${
        large ? "size-12 text-(length:--mc-text-lg)" : "size-8 text-(length:--mc-text-sm)"
      }`}
    />
  );
}

const ITEM = `flex w-full items-center gap-3 rounded-(--mc-radius) border-0 bg-transparent px-3 py-2 text-start font-sans text-(length:--mc-text-base) leading-snug font-medium text-fg no-underline hover:bg-surface-2 ${TARGET} ${TRANSITION} ${FOCUS_RING}`;

export function AccountButton({ me }: { me: MeBody }) {
  const [open, setOpen] = useState(false);
  const path = useSyncExternalStore(subscribe, currentPath);
  const [seen, setSeen] = useState(path);
  if (path !== seen) {
    setSeen(path);
    setOpen(false);
  }
  const [unsent, setUnsent] = useState(0);
  const { busy, failure, run } = useAction();
  const everywhere = useId();
  useEffect(() => {
    if (!open) return;
    void waitingBoards(namesFor(me.user.id)).then((boards) => {
      setUnsent([...boards.values()].reduce((sum, n) => sum + n, 0));
    }, console.warn);
  }, [open, me.user.id]);
  const imIn = me.studentIn?.length && studentOnly(me) ? classesImIn(me) : [];
  return (
    <>
      <Button
        variant="quiet"
        iconOnly
        icon={<Initials name={me.user.name} />}
        aria-label="Your account"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      />
      <Dialog
        size="panel"
        open={open}
        title="Your account"
        onClose={() => setOpen(false)}
        footer={
          <Button
            variant="primary"
            icon={<LogOut size={18} />}
            className="w-full"
            aria-disabled={busy}
            onClick={() => void run(() => signOut(false))}
          >
            Sign out
          </Button>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Initials name={me.user.name} large />
            <p className={`m-0 leading-snug ${WRAP}`}>
              <b className="font-semibold">{me.user.name}</b>
              <br />
              <span className="text-muted">{me.user.email}</span>
            </p>
          </div>
          {imIn.length ? (
            <div>
              <p className="m-0 text-(length:--mc-text-sm) font-semibold text-muted">Classes you're in</p>
              <ul className={`m-0 mt-1 flex list-none flex-col gap-1 p-0 ${WRAP}`}>
                {imIn.map((c) => (
                  <li key={`${c.studentId}:${c.id}`}>
                    {c.name} <span className="text-muted">({c.school})</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {open ? <Payment me={me} /> : null}
          {unsent ? (
            <Banner tone="problem" role="alert">
              {unsent === 1 ? "1 change to your boards hasn't" : `${unsent} changes to your boards haven't`} been sent
              yet. If you sign out now, {unsent === 1 ? "it stays" : "they stay"} on this device and{" "}
              {unsent === 1 ? "is" : "are"} sent when you sign in here again.
            </Banner>
          ) : null}
          <Problem failure={failure} />
          <div className="-mx-3 -mb-3 flex flex-col gap-(--mc-size-gap)">
            <button
              type="button"
              aria-describedby={`${everywhere}-what`}
              aria-disabled={busy || undefined}
              className={ITEM}
              onClick={() => void run(() => signOut(true))}
            >
              <span aria-hidden="true" className={`${ICON} text-muted`}>
                <MonitorSmartphone />
              </span>
              <span className="min-w-0">
                <span className="block">Sign out everywhere</span>
                <span
                  aria-hidden="true"
                  id={`${everywhere}-what`}
                  className="block text-(length:--mc-text-sm) font-normal text-muted"
                >
                  On every other computer too
                </span>
              </span>
            </button>
            <Go to={{ name: "delete-account" }} className={ITEM}>
              <span aria-hidden="true" className={`${ICON} text-muted`}>
                <Trash2 />
              </span>
              Delete my account…
            </Go>
          </div>
        </div>
      </Dialog>
    </>
  );
}
