/**
 * Folders in My boards: the path to the open one, its folders, and the dialogs that make, rename, move and delete them
 * or move a board. Everything moves by menu, never by dragging alone.
 */
import { useState, type FormEvent } from "react";
import type { FolderBody } from "../../../../shared/boards";
import { Button, Dialog } from "../../../ui/base";
import { childrenOf, destinations, pathTo } from "../../logic/folders";
import type { Failure } from "../../logic/api";
import { LIST, NameField, Problem, ROW, Select, STACK, WRAP } from "../ui";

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
  return (
    <nav aria-label="Folder path" className="flex flex-wrap items-center gap-(--mc-size-gap)">
      <Button onClick={() => onOpen(null)}>All boards</Button>
      {path.slice(0, -1).map((f) => (
        <Button key={f.id} onClick={() => onOpen(f.id)} className={WRAP}>
          {f.name}
        </Button>
      ))}
      <span aria-current="location" className={`font-bold ${WRAP}`}>
        In folder: {path.at(-1)?.name}
      </span>
    </nav>
  );
}

export function FolderList({
  folders,
  current,
  onOpen,
  onOptions,
}: {
  folders: readonly FolderBody[];
  current: string | null;
  onOpen(id: string): void;
  onOptions(folder: FolderBody): void;
}) {
  const here = childrenOf(folders, current);
  if (!here.length) return null;
  return (
    <ul className={LIST} aria-label="Folders">
      {here.map((folder) => (
        <li key={folder.id} className={ROW}>
          <Button onClick={() => onOpen(folder.id)} className={WRAP}>
            Folder: {folder.name}
          </Button>
          <Button aria-haspopup="dialog" onClick={() => onOptions(folder)}>
            Options<span className="sr-only"> for folder {folder.name}</span>
          </Button>
        </li>
      ))}
    </ul>
  );
}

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
          <Button onClick={onClose}>Cancel</Button>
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
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" aria-disabled={busy} onClick={() => done()}>
            {confirm}
          </Button>
        </>
      }
    >
      <form className="flex flex-col gap-(--mc-size-gap)" onSubmit={done} noValidate>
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
