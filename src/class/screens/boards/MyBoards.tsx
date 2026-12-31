/** My boards: the teacher's boards saved online, and the one on this device if they want a copy of it there. */
import { useEffect, useState, type FormEvent } from "react";
import type { MeBody } from "../../../../shared/auth";
import type { FolderBody } from "../../../../shared/boards";
import { announce } from "../../../a11y/announcer";
import { downloadDocument } from "../../../persistence/file";
import { Button, Dialog } from "../../../ui/base";
import {
  copyOnDevice,
  deleteBoard,
  duplicateBoard,
  loadLibrary,
  nearlyFull,
  newBoard,
  removeFromDevice,
  renameBoard,
  sendAll,
  type Library,
  type Listed,
} from "../../logic/boards/library";
import { localBoard, noteTold, wasTold } from "../../logic/boards/local";
import { navigate } from "../../logic/router";
import { childrenOf, folderOfBoard } from "../../logic/folders";
import { api } from "../../logic/endpoints";
import { focusHeading } from "../focus";
import { Hint } from "../goals/fields";
import { FolderList, FolderName, FolderPath, MoveDialog } from "./Folders";
import { useAction, useLoad } from "../hooks";
import { Confirm, Go, LIST, NameField, Problem, ROW, Screen, Select, WRAP } from "../ui";
import { roomWords, size } from "./words";

type Open =
  | { what: "new" }
  | { what: "new-folder" }
  | { what: "folder-menu" | "folder-rename" | "folder-move" | "folder-delete"; folder: FolderBody }
  | { what: "move"; board: Listed }
  | { what: "menu" | "rename" | "delete" | "remove"; board: Listed; gone?: boolean }
  | { what: "local" };

const day = (at: number) =>
  new Date(at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

function about(board: Listed): string {
  return [
    `Changed ${day(board.updatedAt)}`,
    size(board.used),
    board.waiting ? "Has changes waiting to send" : "",
    board.onDevice ? "Opens without internet" : "Needs internet the first time",
  ]
    .filter(Boolean)
    .join(". ");
}

/** A name to type, for a new board or a new name. */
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
  /** Where a new board may be made; asked only when there is more than one. */
  places?: MeBody["organizations"];
  onDone(name: string, organizationId: string): void;
  onClose(): void;
  busy: boolean;
  failure: Parameters<typeof Problem>[0]["failure"];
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
          label="Board name"
          value={name}
          maxLength={200}
          onChange={setName}
          error={missing && !name.trim() ? "Type a name for the board." : ""}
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

/** Told once about the board kept without an account. A copy goes online only when the teacher says so. */
function LocalBoard({ userId, onAdd }: { userId: string; onAdd(content: Uint8Array): void }) {
  const [content, setContent] = useState<Uint8Array | null>(null);
  const [told, setTold] = useState(() => wasTold(userId));
  useEffect(() => {
    let left = false;
    void localBoard().then((found) => {
      if (!left) setContent(found);
    });
    return () => void (left = true);
  }, []);
  if (!content) return null;
  const answer = (add: boolean) => {
    noteTold(userId);
    setTold(true);
    if (add) onAdd(content);
  };
  return (
    <section aria-label="The board on this device" className="flex flex-col items-start gap-(--mc-size-gap)">
      {told ? (
        <Button onClick={() => onAdd(content)}>Copy the board on this device to My boards</Button>
      ) : (
        <div className="flex flex-col items-start gap-(--mc-size-gap) rounded-(--mc-radius) bg-surface p-3">
          <p className="m-0">
            There is a board saved on this device, made without an account. It stays here and isn't uploaded. If it is
            yours, you can add a copy of it to My boards.
          </p>
          <div className="flex flex-wrap gap-(--mc-size-gap)">
            <Button variant="primary" onClick={() => answer(true)}>
              Add a copy
            </Button>
            <Button onClick={() => answer(false)}>Not now</Button>
          </div>
        </div>
      )}
    </section>
  );
}

export function MyBoards({ me }: { me: MeBody }) {
  const userId = me.user.id;
  const { data, failure, reload } = useLoad<Library>("boards", () => loadLibrary(userId));
  const [open, setOpen] = useState<Open | null>(null);
  const [notice, setNotice] = useState("");
  const action = useAction();
  // Without internet there are no folders here: every board is listed.
  const tree = useLoad("folders", () => api.folders(userId));
  const folders = tree.failure ? [] : (tree.data?.folders ?? []);
  const [current, setCurrent] = useState<string | null>(null);
  const openFolder = folders.find((f) => f.id === current);
  // A folder that is gone (deleted elsewhere) shows the top.
  const here = openFolder ? openFolder.id : null;
  const goto = (id: string | null) => {
    setCurrent(id);
    focusHeading();
  };
  // What waits from boards that aren't open goes now, and again when the internet is back.
  useEffect(() => {
    const send = () => void sendAll(userId).then(() => reload(), console.warn);
    send();
    window.addEventListener("online", send);
    return () => window.removeEventListener("online", send);
  }, [userId, reload]);

  const close = () => {
    setOpen(null);
    action.clear();
  };
  const done = (said: string) => {
    close();
    setNotice(said);
    announce(said);
    void reload();
    void tree.reload();
  };
  const act = (what: () => Promise<unknown>, said: string) =>
    void action.run(what).then((ok) => {
      if (ok) return done(said);
      void reload();
      void tree.reload();
    });
  const add = (name: string, organizationId: string, content?: Uint8Array) =>
    void action.run(async () => {
      const made = await newBoard(userId, organizationId, name, content);
      // Into the folder that is open, if it is of the same space.
      if (openFolder && openFolder.organizationId === organizationId && !content)
        await api.moveBoard(userId, made.id, openFolder.id);
      // A copy of the board on this device is made to be looked at later; a new board, to work on now.
      if (content) done(`Added ${made.name} to My boards`);
      else navigate({ name: "board", boardId: made.id });
    });
  const save = (board: Listed) =>
    void action.run(async () => void downloadDocument(await copyOnDevice(userId, board.id)));

  const room = data?.room;
  const chosen = open && "board" in open ? open.board : null;
  const folder = open && "folder" in open ? open.folder : null;
  const shown = data?.boards.filter((b) => (tree.failure ? true : folderOfBoard(folders, b.folderId) === here)) ?? [];
  return (
    <Screen heading="My boards" notice={notice}>
      {data?.failure ? (
        <p role="status" className="m-0 rounded-(--mc-radius) bg-warn-bg p-3">
          {data.failure === "offline"
            ? "No internet. This is the list as it was last seen. Boards on this device open and save here."
            : "The list couldn't be fetched. This is what is on this device."}
        </p>
      ) : null}
      <Problem failure={failure ?? (open ? null : action.failure)} onRetry={() => void reload()} />
      {room ? (
        <p className={nearlyFull(room) ? "m-0 rounded-(--mc-radius) bg-warn-bg p-3 font-bold" : "m-0 text-muted"}>
          {nearlyFull(room)
            ? `${roomWords(room.used, room.limit)} Delete boards you don't need.`
            : `${size(room.used)} of ${size(room.limit)} used.`}
        </p>
      ) : null}
      <Hint context={{ kind: "mode", mode: "folders" }} />
      <p className="m-0 flex flex-wrap gap-(--mc-size-gap)">
        <Button variant="primary" onClick={() => setOpen({ what: "new" })}>
          New board
        </Button>
        <Button aria-haspopup="dialog" onClick={() => setOpen({ what: "new-folder" })}>
          New folder
        </Button>
      </p>
      <FolderPath folders={folders} current={here} onOpen={goto} />
      <FolderList
        folders={folders}
        current={here}
        onOpen={goto}
        onOptions={(f) => setOpen({ what: "folder-menu", folder: f })}
      />
      <LocalBoard userId={userId} onAdd={(content) => add("From this device", me.organizations[0]!.id, content)} />
      {data && data.boards.length === 0 ? <p>No boards online yet.</p> : null}
      {data && data.boards.length > 0 && !shown.length && !childrenOf(folders, here).length ? (
        <p>Nothing in here yet.</p>
      ) : null}
      <ul className={LIST} aria-label="Boards">
        {shown.map((board) => (
          <li key={board.id} className={ROW}>
            <Go to={{ name: "board", boardId: board.id }}>{board.name}</Go>
            <span className={`text-muted ${WRAP}`}>{about(board)}</span>
            <Button aria-haspopup="dialog" onClick={() => setOpen({ what: "menu", board })}>
              Options<span className="sr-only"> for {board.name}</span>
            </Button>
          </li>
        ))}
      </ul>
      {data?.gone.length ? (
        <>
          <h2 className="m-0 text-(length:--mc-text-lg)">Not online any more</h2>
          <p className="m-0">These were deleted online. Each is still on this device.</p>
          <ul className={LIST} aria-label="Not online any more">
            {data.gone.map((board) => (
              <li key={board.id} className={ROW}>
                <span className={WRAP}>
                  <b>{board.name}</b>
                  {board.waiting ? ". Has changes that were never sent" : ""}
                </span>
                <Button onClick={() => save(board)}>
                  Save a copy<span className="sr-only"> of {board.name}</span>
                </Button>
                <Button onClick={() => setOpen({ what: "remove", board })}>
                  Remove<span className="sr-only"> {board.name} from this device</span>
                </Button>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {open?.what === "new" ? (
        <Naming
          heading="New board"
          confirm="Make it"
          start=""
          places={me.organizations}
          onDone={(name, organizationId) => add(name, organizationId)}
          onClose={close}
          busy={action.busy}
          failure={action.failure}
        />
      ) : null}
      {open?.what === "new-folder" ? (
        <FolderName
          heading="New folder"
          confirm="Make it"
          start=""
          places={openFolder ? undefined : me.organizations}
          onDone={(name, organizationId) =>
            act(
              () => api.makeFolder(userId, openFolder?.organizationId ?? organizationId, openFolder?.id ?? null, name),
              `Made the folder ${name}`,
            )
          }
          onClose={close}
          busy={action.busy}
          failure={action.failure}
        />
      ) : null}
      {open?.what === "folder-menu" && folder ? (
        <Dialog open title="Folder options" onClose={close}>
          <div className="flex flex-col items-start gap-(--mc-size-gap)">
            <p className={`m-0 font-bold ${WRAP}`}>{folder.name}</p>
            <Button onClick={() => setOpen({ what: "folder-rename", folder })}>Rename</Button>
            <Button onClick={() => setOpen({ what: "folder-move", folder })}>Move</Button>
            <Button variant="danger" onClick={() => setOpen({ what: "folder-delete", folder })}>
              Delete
            </Button>
          </div>
        </Dialog>
      ) : null}
      {open?.what === "folder-rename" && folder ? (
        <FolderName
          heading="Rename folder"
          confirm="Rename"
          start={folder.name}
          onDone={(name) => {
            const now = folders.find((f) => f.id === folder.id) ?? folder;
            act(() => api.changeFolder(userId, now.id, { name, version: now.version }), `Renamed to ${name}`);
          }}
          onClose={close}
          busy={action.busy}
          failure={action.failure}
        />
      ) : null}
      {open?.what === "folder-move" && folder ? (
        <MoveDialog
          heading="Move folder"
          folders={folders}
          organizationId={folder.organizationId}
          moving={folder.id}
          from={folder.parentId}
          onMove={(parentId) => {
            const now = folders.find((f) => f.id === folder.id) ?? folder;
            act(() => api.changeFolder(userId, now.id, { parentId, version: now.version }), `Moved ${now.name}`);
          }}
          onClose={close}
          busy={action.busy}
          failure={action.failure}
        />
      ) : null}
      {open?.what === "folder-delete" && folder ? (
        <Confirm
          heading="Delete this folder?"
          confirm="Delete folder"
          busy={action.busy}
          failure={action.failure}
          onClose={close}
          onConfirm={() => act(() => api.deleteFolder(userId, folder.id), `Deleted the folder ${folder.name}`)}
        >
          <p className={WRAP}>
            Only the folder <b>{folder.name}</b> goes. The boards and folders in it move up to where it was.
          </p>
        </Confirm>
      ) : null}
      {open?.what === "move" && chosen ? (
        <MoveDialog
          heading="Move to folder"
          folders={folders}
          organizationId={chosen.organizationId}
          moving={null}
          from={folderOfBoard(folders, chosen.folderId)}
          onMove={(to) => act(() => api.moveBoard(userId, chosen.id, to), `Moved ${chosen.name}`)}
          onClose={close}
          busy={action.busy}
          failure={action.failure}
        />
      ) : null}
      {open?.what === "menu" && chosen ? (
        <Dialog open title="Board options" onClose={close}>
          <div className="flex flex-col items-start gap-(--mc-size-gap)">
            {/* A name can be long: it is in the part that scrolls, not in the title. */}
            <p className={`m-0 font-bold ${WRAP}`}>{chosen.name}</p>
            <Button onClick={() => setOpen({ what: "rename", board: chosen })}>Rename</Button>
            {tree.failure ? null : (
              <Button onClick={() => setOpen({ what: "move", board: chosen })}>Move to folder</Button>
            )}
            <Button
              aria-disabled={action.busy}
              onClick={() =>
                act(async () => {
                  const made = await duplicateBoard(userId, chosen, `Copy of ${chosen.name}`.slice(0, 200));
                  if (chosen.folderId) await api.moveBoard(userId, made.id, chosen.folderId);
                }, `Copied ${chosen.name}`)
              }
            >
              Duplicate
            </Button>
            <Button variant="danger" onClick={() => setOpen({ what: "delete", board: chosen })}>
              Delete
            </Button>
            <Problem failure={action.failure} />
          </div>
        </Dialog>
      ) : null}
      {open?.what === "rename" && chosen ? (
        <Naming
          heading="Rename board"
          confirm="Rename"
          start={chosen.name}
          // The newest version of it, so that trying again after "someone else changed this first" can work.
          onDone={(name) =>
            act(
              () => renameBoard(userId, data?.boards.find((b) => b.id === chosen.id) ?? chosen, name),
              `Renamed to ${name}`,
            )
          }
          onClose={close}
          busy={action.busy}
          failure={action.failure}
        />
      ) : null}
      {open?.what === "delete" && chosen ? (
        <Confirm
          heading="Delete this board?"
          confirm="Delete board"
          onConfirm={() => act(() => deleteBoard(userId, chosen.id), `Deleted ${chosen.name}`)}
          onClose={close}
          busy={action.busy}
          failure={action.failure}
        >
          <p className={WRAP}>
            <b>{chosen.name}</b> is deleted online and from this device, and can't be brought back.
            {chosen.waiting ? " It has changes on this device that were never sent: they go too." : ""}
          </p>
        </Confirm>
      ) : null}
      {open?.what === "remove" && chosen ? (
        <Confirm
          heading="Remove from this device?"
          confirm="Remove it"
          onConfirm={() => act(() => removeFromDevice(userId, chosen.id), `Removed ${chosen.name}`)}
          onClose={close}
          busy={action.busy}
          failure={action.failure}
        >
          <p className={WRAP}>
            <b>{chosen.name}</b> isn't online any more, so this is the last of it. Save a copy first if you want it.
          </p>
        </Confirm>
      ) : null}
    </Screen>
  );
}
