/** A teacher's assignments: make, open, copy, rename and delete them. */
import {
  ClipboardList,
  Copy,
  Library,
  ListChecks,
  MoreHorizontal,
  Pencil,
  Plus,
  Send,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import type { MeBody } from "../../../../shared/auth";
import { announce } from "../../../a11y/announcer";
import { Button, Dialog, Menu, type MenuItem } from "../../../ui/base";
import { FOCUS_RING, ICON } from "../../../ui/base/styles";
import {
  deleteAssignment,
  duplicateAssignment,
  givenTo,
  loadAssignments,
  newAssignment,
  renameAssignment,
  type Assignments,
  type Listed,
} from "../../logic/assignments/manage";
import { ApiFailure } from "../../logic/api";
import { navigate } from "../../logic/router";
import { focusHeading } from "../focus";
import { useAction, useLoad } from "../hooks";
import {
  Banner,
  CARD_LOOK,
  CHECK,
  CHECKBOX,
  Empty,
  Go,
  Loading,
  NameField,
  Problem,
  Screen,
  Select,
  WRAP,
} from "../ui";
import { ReadyMade } from "./ReadyMade";

type Open =
  | { what: "new" }
  | { what: "ready" }
  | { what: "rename"; assignment: Listed }
  | { what: "delete"; assignment: Listed; classes: number };

const day = (at: number) =>
  new Date(at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

function Naming({
  heading,
  confirm,
  start,
  places,
  onDone,
  onClose,
  busy,
  failure,
}: {
  heading: string;
  confirm: string;
  start: string;
  places?: MeBody["organizations"];
  onDone(title: string, organizationId: string): void;
  onClose(): void;
  busy: boolean;
  failure: Parameters<typeof Problem>[0]["failure"];
}) {
  const [title, setTitle] = useState(start);
  const [place, setPlace] = useState(places?.[0]?.id ?? "");
  const [missing, setMissing] = useState(false);
  const done = (event?: FormEvent) => {
    event?.preventDefault();
    if (busy) return;
    if (title.trim()) onDone(title.trim(), place);
    else setMissing(true);
  };
  return (
    <Dialog
      open
      title={heading}
      onClose={onClose}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" aria-disabled={busy} onClick={() => done()}>
            {confirm}
          </Button>
        </>
      }
    >
      <form className="flex flex-col tgap-4" onSubmit={done} noValidate>
        <NameField
          label="Title"
          value={title}
          maxLength={200}
          error={missing && !title.trim() ? "Give it a title." : undefined}
          onChange={setTitle}
        />
        {places && places.length > 1 ? (
          <Select
            label="Where it belongs"
            value={place}
            onChange={setPlace}
            options={places.map((o) => ({ value: o.id, label: o.name }))}
          />
        ) : null}
        <Problem failure={failure} />
      </form>
    </Dialog>
  );
}

/** Deleting says what stays, and offers the students' work separately, off unless ticked. */
function Deleting({
  assignment,
  classes,
  onConfirm,
  onClose,
  busy,
  failure,
}: {
  assignment: Listed;
  classes: number;
  onConfirm(withGiven: boolean): void;
  onClose(): void;
  busy: boolean;
  failure: Parameters<typeof Problem>[0]["failure"];
}) {
  const [work, setWork] = useState(false);
  return (
    <Dialog
      open
      title="Delete this assignment?"
      onClose={onClose}
      footer={
        <>
          <Button variant="primary" onClick={onClose}>
            Keep it
          </Button>
          <Button variant="danger" aria-disabled={busy} onClick={() => !busy && onConfirm(work)}>
            {work ? "Delete it and the students' work" : "Delete assignment"}
          </Button>
        </>
      }
    >
      <div className={`flex flex-col tgap-3 leading-snug ${WRAP}`}>
        <p className="m-0">
          <b>{assignment.title}</b> is deleted, with its board. It can't be brought back.
          {assignment.waiting ? " It has changes on this device that were never sent: they go too." : ""}
        </p>
        {classes ? (
          <>
            <p className="m-0">
              What you gave to {classes === 1 ? "a class" : `${classes} classes`} stays there, with the students' work.
            </p>
            <label className={CHECK}>
              <input type="checkbox" className={CHECKBOX} checked={work} onChange={(e) => setWork(e.target.checked)} />
              <span className={WRAP}>Also delete what was given, and the students' work on it</span>
            </label>
          </>
        ) : null}
        <Problem failure={failure} />
      </div>
    </Dialog>
  );
}

export function AssignmentList({ me }: { me: MeBody }) {
  const userId = me.user.id;
  const { data, failure, reload } = useLoad<Assignments>("assignments", () => loadAssignments(userId));
  const [open, setOpen] = useState<Open | null>(null);
  const [notice, setNotice] = useState("");
  const action = useAction();
  const close = () => {
    setOpen(null);
    action.clear();
  };
  const done = (said: string) => {
    close();
    setNotice(said);
    announce(said);
    void reload();
  };
  const actionsFor = (assignment: Listed): MenuItem[] => {
    const assignmentId = assignment.id;
    return [
      {
        label: "Questions",
        icon: <ListChecks />,
        onSelect: () => navigate({ name: "assignment-form", assignmentId }),
      },
      {
        label: "Settings",
        icon: <SlidersHorizontal />,
        onSelect: () => navigate({ name: "assignment-settings", assignmentId }),
      },
      { label: "Give to a class", icon: <Send />, onSelect: () => navigate({ name: "assignment-give", assignmentId }) },
      { label: "Rename", icon: <Pencil />, onSelect: () => setOpen({ what: "rename", assignment }) },
      {
        label: "Duplicate",
        icon: <Copy />,
        onSelect: () =>
          void action.run(async () => {
            await duplicateAssignment(userId, assignmentId);
            done(`Copied ${assignment.title}`);
          }),
      },
      {
        label: "Delete",
        icon: <Trash2 />,
        onSelect: () =>
          void action.run(async () =>
            setOpen({ what: "delete", assignment, classes: await givenTo(userId, assignmentId) }),
          ),
      },
    ];
  };
  const count = data?.assignments.length ?? 0;
  return (
    <Screen
      heading="Assignments"
      notice={notice}
      actions={
        <span className="flex flex-wrap tgap-2">
          <Button icon={<Library size={18} />} aria-haspopup="dialog" onClick={() => setOpen({ what: "ready" })}>
            Ready-made sets
          </Button>
          <Button
            variant="primary"
            icon={<Plus size={20} />}
            aria-haspopup="dialog"
            onClick={() => setOpen({ what: "new" })}
          >
            New assignment
          </Button>
        </span>
      }
    >
      {data?.failure ? (
        <Banner tone="problem" role="status">
          {data.failure === "offline" ? "No internet." : "The list couldn't be fetched."} These are the assignments on
          this device.
        </Banner>
      ) : null}
      <Problem failure={failure ?? (open ? null : action.failure)} onRetry={() => void reload()} />
      {!data && !failure ? <Loading /> : null}
      {data && count === 0 ? (
        <Empty icon={<ClipboardList />}>
          <p className="m-0 font-semibold">No assignments yet.</p>
          <p className="m-0 mt-1 text-muted">Make one of your own, or start from a ready-made set.</p>
        </Empty>
      ) : null}
      <ul
        className={`m-0 grid list-none grid-cols-1 tgap-3 p-0 md:grid-cols-2 ${count ? "" : "hidden"}`}
        aria-label="Assignments"
      >
        {data?.assignments.map((a) => (
          <li
            key={a.id}
            className={`group flex items-center gap-1 pe-2 transition-[border-color,box-shadow] duration-(--mc-duration-fast) ease-(--mc-ease) hover:border-accent hover:shadow-(--mc-shadow) ${CARD_LOOK}`}
          >
            <Go
              to={{ name: "assignment", assignmentId: a.id }}
              className={`flex min-w-0 flex-1 items-center gap-3 self-stretch rounded-(--mc-radius-lg) py-3 ps-3 pe-1 text-fg no-underline ${FOCUS_RING}`}
            >
              <span aria-hidden="true" className={`${ICON} size-10 rounded-(--mc-radius) bg-selected text-accent`}>
                <ClipboardList />
              </span>
              <span className={`flex flex-1 flex-col gap-0.5 leading-snug ${WRAP}`}>
                <span className="font-semibold group-hover:text-accent">{a.title}</span>
                <span className="text-(length:--mc-text-sm) text-muted">
                  {[a.updatedAt === null ? "" : `Changed ${day(a.updatedAt)}`, a.waiting ? "Has changes waiting" : ""]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            </Go>
            <Menu
              variant="quiet"
              align="end"
              iconOnly
              icon={<MoreHorizontal size={20} />}
              aria-label={`Actions for ${a.title}`}
              items={actionsFor(a)}
            />
          </li>
        ))}
      </ul>

      {open?.what === "new" ? (
        <Naming
          heading="New assignment"
          confirm="Make it"
          start=""
          places={me.organizations}
          onDone={(title, organizationId) =>
            void action.run(async () => {
              const id = await newAssignment(userId, organizationId, title);
              navigate({ name: "assignment", assignmentId: id });
            })
          }
          onClose={close}
          busy={action.busy}
          failure={action.failure}
        />
      ) : null}
      {open?.what === "ready" ? (
        <ReadyMade me={me} onAdded={(title) => done(`Added ${title}`)} onClose={close} />
      ) : null}
      {open?.what === "rename" ? (
        <Naming
          heading="Rename assignment"
          confirm="Rename"
          start={open.assignment.title}
          onDone={(title) =>
            void action.run(async () => {
              const outcome = await renameAssignment(userId, open.assignment.id, title);
              if (outcome === "clash") return done("Changed in two places. Open it to choose which to keep.");
              if (outcome !== "saved") throw new ApiFailure(outcome);
              done(`Renamed to ${title}`);
            })
          }
          onClose={close}
          busy={action.busy}
          failure={action.failure}
        />
      ) : null}
      {open?.what === "delete" ? (
        <Deleting
          assignment={open.assignment}
          classes={open.classes}
          onConfirm={(withGiven) =>
            void action.run(async () => {
              await deleteAssignment(userId, open.assignment.id, withGiven);
              done(`Deleted ${open.assignment.title}`);
              focusHeading();
            })
          }
          onClose={close}
          busy={action.busy}
          failure={action.failure}
        />
      ) : null}
    </Screen>
  );
}
