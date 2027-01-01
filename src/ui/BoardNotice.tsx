import { useEffect } from "react";
import { CircleCheck, Hourglass, TriangleAlert } from "lucide-react";
import { CloseButton } from "./base";
import { NOTICE, NOTICE_DANGER } from "./base/styles";
import { closeNotice, useBoardNotice } from "./boardNotice";

/** The message over the board (boardNotice.ts), under the top row. */
export function BoardNotice() {
  const notice = useBoardNotice((s) => s.notice);
  // It is about this board: it doesn't wait for the next one.
  useEffect(() => closeNotice, []);
  if (!notice) return null;
  const { text, tone, progress } = notice;
  if (tone === "problem")
    return (
      <div
        data-anim="drop"
        data-testid="board-notice"
        data-tone={tone}
        className={`mc-board-notice ${NOTICE} ${NOTICE_DANGER}`}
      >
        <TriangleAlert size={18} aria-hidden="true" className="shrink-0" />
        <p role="alert" className="m-0 min-w-0">
          {text}
        </p>
        <CloseButton aria-label="Close this message" onClick={closeNotice} />
      </div>
    );
  return (
    // Said by the announcer, so its words here are for the eye only.
    <div
      data-anim="drop"
      data-testid="board-notice"
      data-tone={tone}
      aria-hidden="true"
      className={`mc-board-notice pointer-events-none! pe-3.5! ${NOTICE}`}
    >
      {tone === "busy" ? (
        <Hourglass size={18} className="shrink-0 text-accent" />
      ) : (
        <CircleCheck size={18} className="shrink-0 text-accent" />
      )}
      <span className="min-w-0">{text}</span>
      {progress && progress.total > 1 ? (
        <span className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-surface-2">
          <span
            className="block h-full rounded-full bg-accent transition-[width] duration-(--mc-duration) ease-(--mc-ease)"
            style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }}
          />
        </span>
      ) : null}
    </div>
  );
}
