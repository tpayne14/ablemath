/** A page about one assignment (its questions, settings, giving it out): opens it, and leads to the others. */
import { CloudCheck, PenLine } from "lucide-react";
import type { ReactNode } from "react";
import { useStore } from "zustand";
import type { OpenAssignment } from "../../logic/assignments/open";
import type { Route } from "../../logic/router";
import { useStatus } from "../boards/status";
import { TabRow, type RowTab } from "../TabRow";
import { Banner, CONTROL_LINK, Go, Problem, Screen, WRAP } from "../ui";
import { Problems } from "./Problems";
import { useAssignment, useAssignmentState } from "./useAssignment";
import { bothWhere } from "./words";

export type AssignmentPage = Extract<Route["name"], "assignment-form" | "assignment-settings" | "assignment-give">;

const TABS: readonly (readonly [AssignmentPage, string])[] = [
  ["assignment-form", "Questions"],
  ["assignment-settings", "Settings"],
  ["assignment-give", "Give to a class"],
];

function Opened({
  open,
  page,
  assignmentId,
  children,
}: {
  open: OpenAssignment;
  page: AssignmentPage;
  assignmentId: string;
  children(open: OpenAssignment): ReactNode;
}) {
  const state = useAssignmentState(open);
  const board = useStatus(open.board);
  useStore(open.board.workspace.store, (s) => s.doc);
  const { clashes } = state.saved;
  const { unplaced, empty } = open.audit();
  const said = bothWhere(state, board);
  const tabs = TABS.map(([name, label]): RowTab => ({
    key: name,
    to: { name, assignmentId },
    label,
    current: name === page ? "page" : false,
  }));
  return (
    <Screen
      heading={state.saved.mine.title}
      page={TABS.find(([name]) => name === page)![1]}
      actions={
        <span className="flex flex-wrap items-center tgap-x-4 tgap-y-2">
          {/* Always there, so that what it says next is read out. */}
          <span role="status" className={`text-(length:--mc-text-sm) text-muted ${said.warn ? "sr-only" : ""}`}>
            <span className={`flex items-center gap-1.5 ${WRAP}`}>
              <CloudCheck size={16} aria-hidden="true" className="shrink-0" />
              {said.words}
            </span>
          </span>
          <Go to={{ name: "assignment", assignmentId }} className={CONTROL_LINK}>
            <PenLine size={18} aria-hidden="true" />
            Open the board
          </Go>
        </span>
      }
    >
      <nav aria-label="Assignment" className="@container mb-2 border-0 border-b border-solid border-line">
        <TabRow group={`assignment-${assignmentId}`} look="line" tabs={tabs} className="md:-mx-3" />
      </nav>
      {said.warn ? (
        // Read out above, as the page's status.
        <div aria-hidden="true" data-anim="collapse">
          <Banner tone="problem">{said.words}</Banner>
        </div>
      ) : null}
      {clashes.length || unplaced.length || empty.length ? <Problems open={open} /> : null}
      {children(open)}
    </Screen>
  );
}

export function AssignmentScreen({
  userId,
  assignmentId,
  page,
  children,
}: {
  userId: string;
  assignmentId: string;
  page: AssignmentPage;
  children(open: OpenAssignment): ReactNode;
}) {
  const { open, failure, retry } = useAssignment(userId, assignmentId);
  if (!open)
    return (
      <Screen heading={failure ? "This assignment couldn't be opened" : null}>
        <Problem failure={failure} onRetry={retry} />
        {failure ? (
          <span>
            <Go to={{ name: "assignments" }}>All assignments</Go>
          </span>
        ) : null}
      </Screen>
    );
  return (
    <Opened open={open} page={page} assignmentId={assignmentId}>
      {children}
    </Opened>
  );
}
