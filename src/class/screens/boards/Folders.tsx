/**
 * Folders in My boards: the path to the open one, its folders, and the dialogs that make, rename, move and delete them
 * or move a board. Everything moves by menu, never by dragging alone.
 */
import { ChevronRight, Folder, FolderOpen, MoreHorizontal } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { FolderBody } from "../../../../shared/boards";
import { Button, Dialog, Menu, type MenuItem } from "../../../ui/base";
import { FOCUS_RING, ICON } from "../../../ui/base/styles";
import { destinations, pathTo } from "../../logic/folders";
import type { Failure } from "../../logic/api";
import { CARD_LOOK, NameField, Problem, Select, STACK, WRAP } from "../ui";

/** Where one is among the folders: each step above leads back to it. */
export function FolderPath({
  folders,
  current,
  onOpen,
}: {
  folders: readonly FolderBody[];
  current: string | null;
  onOpen(id: string | null): void;
}) {
  if (current === null) return null;
  const path = pathTo(folders, current);
  const steps = [{ id: null, name: "All boards" }, ...path.slice(0, -1)];
  return (
    <nav
      aria-label="Folder path"
      data-anim="collapse"
      className="-ms-[min(1rem,4vw)] flex flex-wrap items-center tgap-1"
    >
      {steps.map((f) => (
        <span key={f.id ?? ""} className="flex min-w-0 items-center gap-1">
          <Button variant="quiet" onClick={() => onOpen(f.id)} className={WRAP}>
            {f.name}
          </Button>
          <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-muted rtl:-scale-x-100" />
        </span>
      ))}
      <span aria-current="location" className={`flex items-center gap-2 px-2 font-semibold ${WRAP}`}>
        <FolderOpen size={20} aria-hidden="true" className="shrink-0 text-accent" />
        {path.at(-1)?.name}
      </span>
    </nav>
  );
}

/** One folder among the cards: the whole of it opens, and its menu is at its end. */
export function FolderCard({
  folder,
  onOpen,
  items,
}: {
  folder: FolderBody;
  onOpen(): void;
  items: readonly MenuItem[];
}) {
  return (
    <li className={`group flex items-center tgap-1 pe-2 ${HOVER_CARD} ${CARD_LOOK}`}>
      <button
        type="button"
        onClick={onOpen}
        className={`flex min-w-0 flex-1 cursor-pointer items-center gap-3 self-stretch rounded-(--mc-radius-lg) border-0 bg-transparent py-3 ps-3 pe-1 text-start font-sans text-(length:--mc-text-base) text-fg ${FOCUS_RING}`}
      >
        <span aria-hidden="true" className={`${ICON} size-10 rounded-(--mc-radius) bg-selected text-accent`}>
          <Folder />
        </span>
        <span className={`flex-1 leading-snug font-semibold group-hover:text-accent ${WRAP}`}>
          <span className="sr-only">Folder: </span>
          {folder.name}
        </span>
      </button>
      <Menu
        variant="quiet"
        align="end"
        iconOnly
        icon={<MoreHorizontal size={20} />}
        aria-label={`Actions for folder ${folder.name}`}
        items={items}
      />
    </li>
  );
}

/** A card that answers the pointer: its edge takes the accent and it lifts a little. */
export const HOVER_CARD =
  "transition-[border-color,box-shadow] duration-(--mc-duration-fast) ease-(--mc-ease) hover:border-accent hover:shadow-(--mc-shadow)";

/** Choosing where a folder or a board goes. */
export function MoveDialog({
  heading,
  folders,
  organizationId,
  moving,
  from,
  onMove,
  onClose,
  busy,
  failure,
}: {
  heading: string;
  folders: readonly FolderBody[];
  organizationId: string;
  /** The folder being moved; null for a board. */
  moving: string | null;
  from: string | null;
  onMove(to: string | null): void;
  onClose(): void;
  busy: boolean;
  failure: Failure | null;
}) {
  const [to, setTo] = useState(from ?? "");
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
          <Button variant="primary" aria-disabled={busy} onClick={() => !busy && onMove(to || null)}>
            Move
          </Button>
        </>
      }
    >
      <div className={STACK}>
        <Select
          label="Move to"
          value={to}
          onChange={setTo}
          options={[
            { value: "", label: "All boards (no folder)" },
            ...destinations(folders, organizationId, moving).map((f) => ({ value: f.id, label: f.name })),
          ]}
        />
        <Problem failure={failure} />
      </div>
    </Dialog>
  );
}

/** A folder's name, for a new folder or a new name. */
export function FolderName({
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
  /** Where a new top folder may be made; asked only when there is more than one. */
  places?: readonly { id: string; name: string }[];
  onDone(name: string, organizationId: string): void;
  onClose(): void;
  busy: boolean;
  failure: Failure | null;
}) {
  const [name, setName] = useState(start);
  const [place, setPlace] = useState(places?.[0]?.id ?? "");
  const [missing, setMissing] = useState(false);
  const done = (event?: FormEvent) => {
    event?.preventDefault();
    if (busy) return;
    if (name.trim()) onDone(name.trim(), place);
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
          label="Folder name"
          value={name}
          maxLength={100}
          onChange={setName}
          error={missing && !name.trim() ? "Type a name for the folder." : ""}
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
