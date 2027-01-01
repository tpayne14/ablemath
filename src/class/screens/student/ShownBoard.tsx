/**
 * What the teacher shows the class: their board, or a student's work without a name, to look at and hear and not to
 * change. It is read from the class (never the student's own storage) and kept up by the room's pokes.
 */
import { useEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { App, type BoardKeeper } from "../../../App";
import { announce } from "../../../a11y/announcer";
import { LiveRegions } from "../../../a11y/LiveRegions";
import type { WorkspaceDocument } from "../../../doc/types";
import { useApplySettings, useResolvedSettings } from "../../../settings/settings";
import { createWorkspace } from "../../../doc/workspace";
import { setQuestionSlot } from "../../../doc/questionSlot";
import type { StudentWorkBody } from "../../../../shared/work";
import { Button } from "../../../ui/base";
import { api } from "../../logic/endpoints";
import { showOn } from "../../logic/marking/replay";
import { studentRooms, viewingShown } from "../../logic/live/rooms";
import { createQuestionSet } from "../../logic/questions/set";
import { createReader } from "../../logic/sync/reader";
import { createQuestionSlot } from "../questions/slot";
import { WRAP } from "../ui";
import { QuestionButton } from "./QuickQuestion";
import { StuckButtons } from "./StuckButton";
import { sayStuck, useRooms, useSaidOfLesson } from "./useRooms";
import { BACK_TO_MINE, SHOWN_HELP, SHOWN_HELP_GONE, SHOWN_LOADING, SHOWN_TROUBLE, SHOWN_WORDS } from "./words";

const AGAIN = 5000;

/** Puts what was read into the boxes' set; the questions only when they differ, so nothing is made afresh. */
function putAnswers(set: ReturnType<typeof createQuestionSet>, news: Pick<StudentWorkBody, "questions" | "answers">) {
  const now = set.getState();
  const questions = Object.fromEntries(news.questions.map((q) => [q.id, q]));
  set.setState({
    answers: news.answers,
    ...(JSON.stringify(now.questions) !== JSON.stringify(questions) && {
      questions,
      order: news.questions.map((q) => q.id),
    }),
  });
}

/**
 * The teacher's help on the shown work, while the teacher has it showing: the whole layer, read anew each time (it
 * comes without what was erased), and gone from this screen the moment it is hidden.
 */
function useShownHelp(studentId: string, classId: string, on: boolean, shownSeq: number | null) {
  const [help, setHelp] = useState<WorkspaceDocument | null>(null);
  if (!on && help) setHelp(null);
  useEffect(() => {
    if (!on) return;
    let left = false;
    let again: ReturnType<typeof setTimeout> | undefined;
    const read = async () => {
      const reader = createReader({
        pull: async () => ({ kind: "updates", updates: await api.shownHelp(studentId, classId) }),
      });
      const ok = await reader.pull();
      if (left) return;
      if (ok) setHelp(reader.doc());
      else again = setTimeout(() => void read(), AGAIN);
    };
    void read();
    return () => {
      left = true;
      clearTimeout(again);
    };
  }, [on, shownSeq, studentId, classId]);
  return on ? help : null;
}

interface ShowingProps {
  studentId: string;
  classId: string;
  kind: "board" | "work";
  helpOn: boolean;
}

function Showing({ studentId, classId, kind, helpOn }: ShowingProps) {
  const { classes } = useRooms();
  const shownSeq = classes[classId]?.shownSeq ?? null;
  const { words: paused } = useSaidOfLesson();
  const [workspace] = useState(() => {
    const board = createWorkspace(() => false);
    board.actions.setReadOnly(true);
    return board;
  });
  const [reader] = useState(() =>
    createReader({
      pull: async (after) => ({ kind: "updates", updates: await api.shownUpdates(studentId, classId, after) }),
    }),
  );
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  // A shown work's questions, to look at: nothing to type or check, and no points or verdicts.
  const [set] = useState(() => createQuestionSet({ mode: "look", questions: [], showPoints: false }));

  useEffect(() => {
    let left = false;
    let again: ReturnType<typeof setTimeout> | undefined;
    const answers = async () => {
      try {
        const news = await api.shownAnswers(studentId, classId);
        if (!left) putAnswers(set, news);
        return true;
      } catch {
        return false;
      }
    };
    const read = async () => {
      const [board, boxes] = await Promise.all([reader.pull(), kind === "work" ? answers() : true]);
      const ok = board && boxes;
      if (left) return;
      const doc = reader.doc();
      if (doc) showOn(workspace, doc);
      setState(ok ? "ready" : "failed");
      clearTimeout(again);
      if (!ok) again = setTimeout(() => void read(), AGAIN);
    };
    void read();
    return () => {
      left = true;
      clearTimeout(again);
    };
  }, [reader, workspace, shownSeq, set, studentId, classId, kind]);
  const help = useShownHelp(studentId, classId, helpOn, shownSeq);
  const helped = Boolean(help);
  const wasHelped = useRef(false);
  useEffect(() => {
    if (helped !== wasHelped.current) announce(helped ? SHOWN_HELP : SHOWN_HELP_GONE);
    wasHelped.current = helped;
  }, [helped]);
  // A teacher's board has no questions of anyone's: its boxes stay unfilled.
  useEffect(() => {
    setQuestionSlot(kind === "work" ? createQuestionSlot(set, { theirs: true }) : null);
    return () => setQuestionSlot(null);
  }, [kind, set]);

  const names = SHOWN_WORDS[kind];
  const trouble = state === "failed" ? SHOWN_TROUBLE : state === "loading" ? SHOWN_LOADING : null;
  const keeper: BoardKeeper = {
    viewOnly: true,
    shown: true,
    helpLayer: help,
    stuck: (on) => sayStuck(classId, on),
    note: (
      <div className={`flex min-w-0 flex-col gap-1 ${WRAP}`}>
        <span className="font-bold">{names}</span>
        {helped ? <span>{SHOWN_HELP}</span> : null}
        {paused ? <span>{paused}</span> : null}
        {trouble ? <span>{trouble}</span> : null}
      </div>
    ),
    warning: null,
    banner: (
      <div
        role="group"
        aria-label="Your teacher's screen"
        className="flex min-w-0 flex-wrap items-center justify-center gap-(--mc-size-gap) rounded-(--mc-radius) border-(length:--mc-border-width) border-solid border-border bg-raised p-2 shadow-(--mc-shadow)"
      >
        <span className={`min-w-0 font-bold ${WRAP}`}>{names}</span>
        {helped ? <span className={`min-w-0 ${WRAP}`}>{SHOWN_HELP}</span> : null}
        {paused ? <span className={`min-w-0 ${WRAP}`}>{paused}</span> : null}
        {trouble ? <span className={`min-w-0 ${WRAP}`}>{trouble}</span> : null}
        <Button
          className="max-w-full whitespace-normal"
          icon={<ArrowLeft size={20} />}
          onClick={() => studentRooms.stepAway()}
        >
          {BACK_TO_MINE}
        </Button>
        <QuestionButton />
        <StuckButtons />
      </div>
    ),
    menuItems: [],
  };
  return <App workspace={workspace} keeper={keeper} />;
}

export function ShownBoard({ studentId }: { studentId: string }) {
  useApplySettings(useResolvedSettings());
  const showing = viewingShown(useRooms());
  if (!showing || !showing.kind) return <LiveRegions />;
  // Another show is another board.
  return (
    <Showing
      key={`${showing.classId}:${showing.since}`}
      studentId={studentId}
      classId={showing.classId}
      kind={showing.kind}
      helpOn={showing.help}
    />
  );
}
