/** My boards: the teacher's boards saved online, and the one on this device if they want a copy of it there. */
import {
  Cloud,
  CloudUpload,
  Copy,
  FolderInput,
  FolderPlus,
  LayoutGrid,
  MonitorUp,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import type { MeBody } from "../../../../shared/auth";
import type { FolderBody } from "../../../../shared/boards";
import { announce } from "../../../a11y/announcer";
import { downloadDocument } from "../../../persistence/file";
import { Button, Dialog, Menu, type MenuItem } from "../../../ui/base";
import { useResolvedSettings } from "../../../settings/settings";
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
import { BoardPicture } from "./BoardPicture";
import { FolderCard, FolderName, FolderPath, HOVER_CARD, MoveDialog } from "./Folders";
import { useAction, useLoad } from "../hooks";
import { Banner, Card, CARD_LOOK, Confirm, Empty, Go, Loading, NameField, Problem, Screen, Select, WRAP } from "../ui";
import { roomWords, size } from "./words";

type Open =
  | { what: "new" }
  | { what: "new-folder" }
  | { what: "folder-rename" | "folder-move" | "folder-delete"; folder: FolderBody }
  | { what: "move" | "rename" | "delete" | "remove"; board: Listed };

const GRID = "m-0 grid list-none grid-cols-1 tgap-3 p-0 sm:grid-cols-2 lg:grid-cols-3";

const day = (at: number) =>
  new Date(at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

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
    <section aria-label="The board on this device">
      {told ? (
        <Button
          variant="quiet"
          icon={<MonitorUp size={18} />}
          className="-ms-[min(1rem,4vw)]"
          onClick={() => onAdd(content)}
        >
          Copy the board on this device to My boards
        </Button>
      ) : (
        <div data-anim="collapse">
          <Banner
            tone="info"
            actions={
              <>
                <Button variant="quiet" onClick={() => answer(false)}>
                  Not now
                </Button>
                <Button variant="primary" onClick={() => answer(true)}>
                  Add a copy
                </Button>
              </>
            }
          >
            There is a board saved on this device, made without an account. It stays here and isn't uploaded. If it is
            yours, you can add a copy of it to My boards.
          </Banner>
        </div>
      )}
    </section>
  );
}

/** How much of the room online is taken: a line that fills, and the words. */
function Room({ used, limit }: { used: number; limit: number }) {
  return (
    <div className="flex items-center gap-3 text-(length:--mc-text-sm) text-muted">
      <span aria-hidden="true" className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-surface-3">
        <span
          className="block h-full min-w-1 rounded-full bg-accent"
          style={{ width: `${Math.min(100, (used / limit) * 100)}%` }}
        />
      </span>
      <p className="m-0 tabular-nums">
        {size(used)} of {size(limit)} used
      </p>
    </div>
  );
}

const BOARD_LINK = `flex min-w-0 flex-1 flex-col gap-0.5 py-3 ps-4 leading-snug text-fg no-underline [overflow-wrap:anywhere] after:absolute after:inset-0 after:rounded-(--mc-radius-lg) focus-visible:outline-none focus-visible:after:outline-(length:--mc-focus-width) focus-visible:after:-outline-offset-2 focus-visible:after:outline-focus focus-visible:after:outline-solid`;

/** One board: a picture of its first page if it is on this device, its name, and what there is to know about it. */
function BoardCard({
  board,
  userId,
  theme,
  items,
}: {
  board: Listed;
  userId: string;
  theme: "light" | "dark";
  items: readonly MenuItem[];
}) {
  return (
    <li className={`group relative flex flex-col overflow-hidden ${HOVER_CARD} ${CARD_LOOK}`}>
      <BoardPicture
        userId={userId}
        boardId={board.id}
        onDevice={board.onDevice}
        changed={board.updatedAt}
        theme={theme}
      />
      <div className="flex flex-1 items-start tgap-1 pe-2">
        {/* Its name and what is under it; a press anywhere on the card, the picture too, lands on it. */}
        <Go to={{ name: "board", boardId: board.id }} className={BOARD_LINK}>
          <span className="font-semibold group-hover:text-accent">{board.name}</span>
          <span className="text-(length:--mc-text-sm) text-muted">
            Changed {day(board.updatedAt)} · {size(board.used)}
          </span>
          {board.waiting ? (
            <span className="flex items-center gap-1.5 text-(length:--mc-text-sm) font-medium text-warn">
              <CloudUpload size={16} aria-hidden="true" className="shrink-0" />
              Has changes waiting to send
            </span>
          ) : null}
          {board.onDevice ? (
            <span className="sr-only">Opens without internet</span>
          ) : (
            <span className="flex items-center gap-1.5 text-(length:--mc-text-sm) text-muted">
              <Cloud size={16} aria-hidden="true" className="shrink-0" />
              Needs internet the first time
            </span>
          )}
        </Go>
        <span className="relative z-1 mt-2">
          <Menu
            variant="quiet"
            align="end"
            iconOnly
            icon={<MoreHorizontal size={20} />}
            aria-label={`Actions for ${board.name}`}
            items={items}
          />
        </span>
      </div>
    </li>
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
  const inside = childrenOf(folders, here);
  const { canvasTheme } = useResolvedSettings();
  const actionsFor = (board: Listed): MenuItem[] => [
    { label: "Rename", icon: <Pencil />, onSelect: () => setOpen({ what: "rename", board }) },
    ...(tree.failure
      ? []
      : [{ label: "Move to folder", icon: <FolderInput />, onSelect: () => setOpen({ what: "move", board }) }]),
    {
      label: "Duplicate",
      icon: <Copy />,
      onSelect: () =>
        act(async () => {
          const made = await duplicateBoard(userId, board, `Copy of ${board.name}`.slice(0, 200));
          if (board.folderId) await api.moveBoard(userId, made.id, board.folderId);
        }, `Copied ${board.name}`),
    },
    { label: "Delete", icon: <Trash2 />, onSelect: () => setOpen({ what: "delete", board }) },
  ];
  const folderActions = (f: FolderBody): MenuItem[] => [
    { label: "Rename", icon: <Pencil />, onSelect: () => setOpen({ what: "folder-rename", folder: f }) },
    { label: "Move", icon: <FolderInput />, onSelect: () => setOpen({ what: "folder-move", folder: f }) },
    { label: "Delete", icon: <Trash2 />, onSelect: () => setOpen({ what: "folder-delete", folder: f }) },
  ];
  return (
    <Screen
      heading="My boards"
      notice={notice}
      actions={
        <span className="flex flex-wrap tgap-2">
          <Button
            icon={<FolderPlus size={18} />}
            aria-haspopup="dialog"
            onClick={() => setOpen({ what: "new-folder" })}
          >
            New folder
          </Button>
          <Button
            variant="primary"
            icon={<Plus size={20} />}
            aria-haspopup="dialog"
            onClick={() => setOpen({ what: "new" })}
          >
            New board
          </Button>
        </span>
      }
    >
      {data?.failure ? (
        <Banner tone="problem" role="status">
          {data.failure === "offline"
            ? "No internet. This is the list as it was last seen. Boards on this device open and save here."
            : "The list couldn't be fetched. This is what is on this device."}
        </Banner>
      ) : null}
      <Problem failure={failure ?? (open ? null : action.failure)} onRetry={() => void reload()} />
      {room && nearlyFull(room) ? (
        <Banner tone="problem">{roomWords(room.used, room.limit)} Delete boards you don't need.</Banner>
      ) : null}
      <FolderPath folders={folders} current={here} onOpen={goto} />
      {here ? null : (
        <LocalBoard userId={userId} onAdd={(content) => add("From this device", me.organizations[0]!.id, content)} />
      )}
      {!data && !failure ? <Loading rows={2} /> : null}
      {inside.length ? (
        <ul className={GRID} aria-label="Folders">
          {inside.map((f) => (
            <FolderCard key={f.id} folder={f} onOpen={() => goto(f.id)} items={folderActions(f)} />
          ))}
        </ul>
      ) : null}
      {data && !shown.length && !inside.length ? (
        <Empty icon={<LayoutGrid />}>
          <p className="m-0 font-semibold">{data.boards.length ? "Nothing in here yet." : "No boards online yet."}</p>
          <p className="m-0 mt-1 text-muted">
            {data.boards.length
              ? "Make a board here, or move one in from its menu."
              : "A board you make here is saved online, and opens on any device you sign in to."}
          </p>
        </Empty>
      ) : null}
      <ul className={`${GRID} ${shown.length ? "" : "hidden"}`} aria-label="Boards">
        {shown.map((board) => (
          <BoardCard key={board.id} board={board} userId={userId} theme={canvasTheme} items={actionsFor(board)} />
        ))}
      </ul>
      {data?.gone.length ? (
        <Card
          heading="Not online any more"
          about="These were deleted online. Each is still on this device."
          className="mt-3"
        >
          <ul className="mc-rows m-0 w-full list-none p-0" aria-label="Not online any more">
            {data.gone.map((board) => (
              <li key={board.id} className="flex flex-wrap items-center justify-between tgap-x-4 tgap-y-2 py-2.5">
                <span className={`flex-[1_1_12rem] leading-snug ${WRAP}`}>
                  <b className="font-semibold">{board.name}</b>
                  {board.waiting ? (
                    <span className="block text-(length:--mc-text-sm) text-warn">Has changes that were never sent</span>
                  ) : null}
                </span>
                <span className="flex flex-wrap tgap-2">
                  <Button onClick={() => save(board)}>
                    Save a copy<span className="sr-only"> of {board.name}</span>
                  </Button>
                  <Button variant="quiet" onClick={() => setOpen({ what: "remove", board })}>
                    Remove<span className="sr-only"> {board.name} from this device</span>
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {room && !nearlyFull(room) ? <Room used={room.used} limit={room.limit} /> : null}
      <Hint context={{ kind: "mode", mode: "folders" }} />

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
