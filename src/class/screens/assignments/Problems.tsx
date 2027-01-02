/**
 * What needs the teacher in an assignment, wherever they are working on it: the same thing changed in two places, a
 * question with no box on the board, and a box with no question. Nothing here is settled without being asked.
 */
import { TriangleAlert } from "lucide-react";
import { useStore } from "zustand";
import { announce } from "../../../a11y/announcer";
import { Button } from "../../../ui/base";
import type { Clash } from "../../logic/assignments/content";
import type { OpenAssignment } from "../../logic/assignments/open";
import { Words } from "../questions/parts";
import { MakeBody } from "../questions/MakeBody";
import { CARD, WRAP } from "../ui";
import { useAssignmentState } from "./useAssignment";
import { clashName, settingWords } from "./words";

const ROW = "flex flex-wrap tgap-2";
const HEADING = "m-0 flex items-center gap-2 text-(length:--mc-text-lg) leading-snug font-semibold";

function Version({
  heading,
  open,
  clash,
  other,
}: {
  heading: string;
  open: OpenAssignment;
  clash: Clash;
  other: boolean;
}) {
  const { saved } = useAssignmentState(open);
  const mine = saved.mine;
  let shown = null;
  if (clash.kind === "title") shown = <p className="m-0">{other ? clash.other : mine.title}</p>;
  else if (clash.kind === "setting")
    shown = <p className="m-0">{settingWords(clash.field, other ? clash.other : mine.settings[clash.field])}</p>;
  else {
    const pair = other ? clash.other : mine.items[clash.id];
    shown = pair ? (
      <>
        <p className="m-0 font-medium">
          <Words text={pair.question.prompt} />
        </p>
        <MakeBody question={pair.question} answerKey={pair.key} />
      </>
    ) : (
      <p className="m-0">Deleted.</p>
    );
  }
  return (
    <div
      className={`flex flex-col items-start tgap-2 rounded-(--mc-radius) border border-solid border-line p-4 leading-snug ${WRAP}`}
    >
      <h3 className="m-0 text-(length:--mc-text-sm) font-semibold text-muted">{heading}</h3>
      {shown}
    </div>
  );
}

export function Problems({ open }: { open: OpenAssignment }) {
  const { saved } = useAssignmentState(open);
  // Looked at again when the board changes.
  useStore(open.board.workspace.store, (s) => s.doc);
  const questions = useStore(open.set, (s) => s.questions);
  const { unplaced, empty } = open.audit();
  const clash = saved.clashes[0];
  const settle = (choice: "keep" | "other" | "both", said: string) => {
    open.settle(choice);
    announce(said);
  };
  return (
    <div className="flex flex-col tgap-3">
      {clash ? (
        <section aria-label="Changed in two places" className={`flex flex-col tgap-3 ${CARD}`}>
          <h2 className={HEADING}>
            <TriangleAlert size={20} aria-hidden="true" className="shrink-0 text-warn" />
            {clashName(clash)} was changed in two places
          </h2>
          <div className="grid grid-cols-1 tgap-3 md:grid-cols-2">
            <Version heading="This one" open={open} clash={clash} other={false} />
            <Version heading="The other one" open={open} clash={clash} other />
          </div>
          <div className={ROW}>
            <Button onClick={() => settle("keep", "Kept this one")}>Keep this one</Button>
            <Button onClick={() => settle("other", "Using the other one")}>Use the other one</Button>
            {clash.kind === "question" ? (
              <Button variant="primary" onClick={() => settle("both", "Both kept, as two questions")}>
                Keep both
              </Button>
            ) : null}
            {saved.clashes.length > 1 ? (
              <span className="self-center text-muted">{saved.clashes.length - 1} more to choose after this.</span>
            ) : null}
          </div>
        </section>
      ) : null}
      {unplaced.length ? (
        <section aria-label="Not on the board" className={`flex flex-col tgap-1 ${CARD}`}>
          <h2 className={HEADING}>
            <TriangleAlert size={20} aria-hidden="true" className="shrink-0 text-warn" />
            Not on the board
          </h2>
          <p className="m-0 text-muted">These questions have no box, so students wouldn't see them.</p>
          <div className="mc-rows">
            {unplaced.map((id) => (
              <div
                key={id}
                data-anim="collapse"
                className="flex flex-wrap items-center justify-between tgap-x-4 tgap-y-2 py-2.5"
              >
                <span className={`flex-[1_1_14rem] leading-snug ${WRAP}`}>
                  <Words text={questions[id]?.prompt ?? ""} />
                </span>
                <span className={ROW}>
                  <Button
                    aria-label={`Put on the board: ${questions[id]?.prompt ?? ""}`}
                    onClick={() => open.place(id)}
                  >
                    Put on the board
                  </Button>
                  <Button
                    variant="danger"
                    aria-label={`Delete the question: ${questions[id]?.prompt ?? ""}`}
                    onClick={() => open.set.getState().drop(id)}
                  >
                    Delete the question
                  </Button>
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
      {empty.length ? (
        <section aria-label="Empty boxes" className={`flex flex-col tgap-3 ${CARD}`}>
          <h2 className={HEADING}>
            <TriangleAlert size={20} aria-hidden="true" className="shrink-0 text-warn" />
            Boxes with no question
          </h2>
          <p className="m-0 text-muted">Their question hasn't arrived on this device, or was deleted.</p>
          <div className={ROW}>
            {empty.map((box) => (
              <Button key={box.id} onClick={() => open.board.workspace.actions.remove([box.id])}>
                Remove {box.label || "the box"}
              </Button>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
