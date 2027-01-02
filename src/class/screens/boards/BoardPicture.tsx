/**
 * A board as a small picture of its first page, drawn from the copy on this device (nothing is asked of the server for
 * it). It is drawn when its card comes into sight; a board that has no copy here, or nothing on it, shows a plain sign.
 * For looking at only: the card says the board's name and what there is to know about it.
 */
import { LayoutGrid } from "lucide-react";
import { Suspense, useEffect, useRef, useState } from "react";
import { BoardStill } from "../../../canvas";
import { referenceOn } from "../../../doc/pages";
import { pagesOf, type WorkspaceDocument } from "../../../doc/types";
import { copyOnDevice } from "../../logic/boards/library";

export function BoardPicture({
  userId,
  boardId,
  onDevice,
  changed,
  theme,
}: {
  userId: string;
  boardId: string;
  onDevice: boolean;
  /** When it was last changed: a newer one is drawn again. */
  changed: number;
  theme: "light" | "dark";
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [page, setPage] = useState<WorkspaceDocument | null>(null);
  useEffect(() => {
    if (!frame.current || !onDevice) return;
    // A little before it is in sight, so that it is there by then.
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && setSeen(true), {
      rootMargin: "200px",
    });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [onDevice]);
  useEffect(() => {
    if (!seen || !onDevice) return;
    let left = false;
    copyOnDevice(userId, boardId).then(
      (doc) => {
        if (!left) setPage(referenceOn(doc, doc, pagesOf(doc)[0]!.id));
      },
      // Without its picture the card is still whole.
      () => {},
    );
    return () => void (left = true);
  }, [seen, onDevice, userId, boardId, changed]);
  return (
    <div
      ref={frame}
      aria-hidden="true"
      className="relative flex aspect-[16/9] items-center justify-center overflow-hidden border-0 border-b border-solid border-line bg-bg text-muted"
    >
      {page ? (
        <Suspense fallback={null}>
          <div className="mc-arrive absolute inset-2">
            <BoardStill document={page} theme={theme} />
          </div>
        </Suspense>
      ) : (
        <LayoutGrid size={28} className="opacity-50" />
      )}
    </div>
  );
}
