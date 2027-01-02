/** /class/board/:id: the app's own board, showing a board saved online. */
import { useEffect, useState } from "react";
import { Cloud } from "lucide-react";
import { App, type BoardKeeper } from "../../../App";
import { announce } from "../../../a11y/announcer";
import { useApplySettings, useResolvedSettings } from "../../../settings/settings";
import { Button } from "../../../ui/base";
import { openBoard, type OpenBoard } from "../../logic/boards/open";
import { BoardDoor } from "../BoardDoor";
import { LINK } from "../ui";
import { SaveNote, SaveWarning } from "./SaveNote";
import { useStatus } from "./status";
import { where } from "./words";

const toMyBoards = () => window.location.assign("/class/boards");

function Kept({ board }: { board: OpenBoard }) {
  const status = useStatus(board);
  const said = where(status);
  const warn = said.warn || status.bad > 0;
  // Read out when something starts to need saying.
  useEffect(() => {
    if (warn) announce(said.words);
  }, [warn, said.words]);
  const keeper: BoardKeeper = {
    note: <SaveNote board={board} />,
    warning: warn ? <SaveWarning board={board} /> : null,
    menuItems: [{ label: "My boards", icon: <Cloud size={20} />, onSelect: toMyBoards }],
  };
  return <App workspace={board.workspace} keeper={keeper} />;
}

export function BoardScreen({ userId, boardId }: { userId: string; boardId: string }) {
  const [tries, setTries] = useState(0);
  const [board, setBoard] = useState<OpenBoard | null>(null);
  const [arrived, setArrived] = useState<boolean | null>(null);
  useApplySettings(useResolvedSettings());
  useEffect(() => {
    document.title = "Board · AbleMath";
    const opening = openBoard(userId, boardId);
    let left = false;
    void opening.arrive().then((here) => {
      if (left) return;
      setBoard(opening);
      setArrived(here);
    });
    return () => {
      left = true;
      setBoard(null);
      setArrived(null);
      void opening.close();
    };
  }, [userId, boardId, tries]);

  if (board && arrived) return <Kept board={board} />;
  return (
    <BoardDoor
      heading={arrived === false ? "This board couldn't be opened" : "Opening your board…"}
      failed={arrived === false}
      back={
        <a href="/class/boards" className={LINK}>
          My boards
        </a>
      }
    >
      {arrived === false ? (
        <>
          <p className="m-0 leading-snug text-muted">
            It isn't on this device yet, and it couldn't be fetched. Check the internet connection, and that it hasn't
            been deleted.
          </p>
          <Button variant="primary" onClick={() => setTries((n) => n + 1)}>
            Try again
          </Button>
        </>
      ) : null}
    </BoardDoor>
  );
}
