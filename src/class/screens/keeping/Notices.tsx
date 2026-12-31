/**
 * What a signed-in adult is told about their own data (server/src/retention.ts): that signing in kept an account that
 * was about to be deleted as unused, and that their boards in a school they were removed from are deleted soon, with
 * the downloads. Each can be put away until tomorrow.
 */
import { useState, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import type { MeBody } from "../../../../shared/auth";
import { downloadDocument } from "../../../persistence/file";
import { Button } from "../../../ui/base";
import { ApiFailure } from "../../logic/api";
import { boardTransport } from "../../logic/boards/device";
import { hideWarning, warningHidden, type Notice as Which } from "../../logic/keeping";
import { createReader } from "../../logic/sync/reader";
import { useAction } from "../hooks";
import { Problem, WRAP } from "../ui";
import { LEAVING, UNUSED } from "./words";

export function KeepingNotices({ me }: { me: MeBody }) {
  return (
    <>
      {me.unused ? (
        <Notice userId={me.user.id} which="unused" heading={UNUSED.heading}>
          <p className={`m-0 ${WRAP}`}>{UNUSED.words(me.unused.deleteOn)}</p>
        </Notice>
      ) : null}
      {me.leaving?.length ? <Leaving userId={me.user.id} spaces={me.leaving} /> : null}
    </>
  );
}

function Leaving({ userId, spaces }: { userId: string; spaces: NonNullable<MeBody["leaving"]> }) {
  const { failure, run } = useAction();
  const [said, setSaid] = useState("");
  // Read from the server: they may not be on this device, and are theirs to read only until that day.
  const save = (board: { id: string; name: string }) =>
    void run(async () => {
      setSaid("");
      const reader = createReader(boardTransport(userId, board.id));
      if (!(await reader.pull())) throw new ApiFailure("offline");
      const doc = reader.doc();
      setSaid(
        doc ? `Downloaded ${board.name} as ${downloadDocument(doc)}.` : `${board.name} is empty: nothing to download.`,
      );
    });
  return (
    <>
      {spaces.map((space) => (
        <Notice key={space.organizationId} userId={userId} which="leaving" heading={LEAVING.heading(space.name)}>
          <p className={`m-0 ${WRAP}`}>{LEAVING.words(space.name, space.deleteOn)}</p>
          <ul className="m-0 flex list-none flex-col items-start gap-(--mc-size-gap) p-0">
            {space.boards.map((board) => (
              <li key={board.id}>
                <Button onClick={() => save(board)}>Download {board.name}</Button>
              </li>
            ))}
          </ul>
        </Notice>
      ))}
      <p role="status" className={`m-0 mb-3 font-bold ${WRAP}`}>
        {said}
      </p>
      <Problem failure={failure} />
    </>
  );
}

function Notice({
  userId,
  which,
  heading,
  children,
}: {
  userId: string;
  which: Which;
  heading: string;
  children: ReactNode;
}) {
  const [hidden, setHidden] = useState(() => warningHidden(userId, new Date(), which));
  if (hidden) return null;
  return (
    <section
      aria-label={heading}
      className="mb-3 flex flex-col items-start gap-(--mc-size-gap) rounded-(--mc-radius) border-(length:--mc-border-width) border-solid border-border bg-warn-bg p-3"
    >
      <h2 className="m-0 flex items-center gap-2 text-(length:--mc-text-lg)">
        <TriangleAlert size={24} aria-hidden="true" className="shrink-0" />
        {heading}
      </h2>
      {children}
      <Button
        onClick={() => {
          hideWarning(userId, new Date(), which);
          setHidden(true);
        }}
      >
        Hide for today
      </Button>
    </section>
  );
}
