/**
 * An assignment's questions in a list, in the order their boxes read: to add, edit, move and remove. The board and the
 * list are two views of one thing.
 */
import { ArrowDown, ArrowDownUp, ArrowUp, ListChecks, Pencil, Trash2 } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useStore } from "zustand";
import { announce } from "../../../a11y/announcer";
import { QUESTION_TYPES, type QuestionType } from "../../../../shared/questions";
import { Button } from "../../../ui/base";
import { slideFrom } from "../../../ui/base/motion";
import { FOCUS_RING } from "../../../ui/base/styles";
import { boxes, renumbered, swap, type Box } from "../../logic/assignments/board";
import type { OpenAssignment } from "../../logic/assignments/open";
import { newDraft } from "../../logic/questions/draft";
import { focusIfLost } from "../focus";
import { Editor } from "../questions/Editor";
import { Words } from "../questions/parts";
import { MakeBody } from "../questions/MakeBody";
import { TypeIcon } from "../questions/TypeIcon";
import { pointsWords, TYPE_NAMES } from "../questions/words";
import { CARD, Confirm, Empty, WRAP } from "../ui";
import { NUMBERS_ONLY_IN_BOXES, SEEN_BY_STUDENTS } from "./words";

/** Two cards that trade places slide past each other: each from where it was. */
function useTradingPlaces() {
  const list = useRef<HTMLOListElement>(null);
  const before = useRef<Map<string, DOMRect> | null>(null);
  const cards = () => [...(list.current?.querySelectorAll<HTMLElement>(":scope > li[data-box]") ?? [])];
  useLayoutEffect(() => {
    const were = before.current;
    before.current = null;
    if (were)
      for (const card of cards()) {
        const from = were.get(card.dataset.box!);
        if (from) slideFrom(card, from);
      }
  });
  return {
    list,
    /** Just before they move. */
    remember: () => {
      before.current = new Map(cards().map((card) => [card.dataset.box!, card.getBoundingClientRect()]));
    },
  };
}

export function Form({ open }: { open: OpenAssignment }) {
  const doc = useStore(open.board.workspace.store, (s) => s.doc);
  const questions = useStore(open.set, (s) => s.questions);
  const keys = useStore(open.set, (s) => s.keys);
  const showPoints = open.state().saved.mine.settings.points;
  const [editing, setEditing] = useState<Box | null>(null);
  const [adding, setAdding] = useState<QuestionType | null>(null);
  const [removing, setRemoving] = useState<Box | null>(null);
  const draft = useMemo(() => adding && newDraft(adding), [adding]);
  const { list, remember } = useTradingPlaces();
  const all = boxes(doc);
  const { actions } = open.board.workspace;

  const move = (at: number, by: -1 | 1) => {
    const [a, b] = [all[at]!, all[at + by]];
    if (!b) return;
    remember();
    actions.applyChanges(swap(a, b));
    announce(`Moved ${a.label} ${by < 0 ? "up" : "down"}`);
  };
  return (
    <div className="grid items-start tgap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="flex min-w-0 flex-col tgap-3">
        {all.length === 0 ? (
          <Empty icon={<ListChecks />}>
            <p className="m-0 font-semibold">No questions yet.</p>
            <p className="m-0 mt-1 text-muted">Choose a kind of question to add the first one.</p>
          </Empty>
        ) : null}
        <ol
          ref={list}
          className={`m-0 flex list-none flex-col tgap-3 p-0 ${all.length ? "" : "hidden"}`}
          aria-label="Questions"
        >
          {all.map((box, i) => {
            const question = questions[box.questionId];
            return (
              <li key={box.id} data-box={box.id} data-anim="collapse" className={`flex flex-col tgap-3 ${CARD}`}>
                <div className="flex flex-wrap items-center justify-between tgap-x-4 tgap-y-2">
                  <div className="flex min-w-0 items-center gap-3">
                    {question ? <TypeIcon type={question.type} tile /> : null}
                    <div className={`leading-snug ${WRAP}`}>
                      <h2 className="m-0 text-(length:--mc-text-base) font-semibold">
                        {box.label}
                        {question ? (
                          <span className="font-normal text-muted"> · {TYPE_NAMES[question.type]}</span>
                        ) : null}
                      </h2>
                      {question && showPoints && question.points !== null ? (
                        <p className="m-0 text-(length:--mc-text-sm) text-muted">{pointsWords(question.points)}</p>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex flex-wrap tgap-1">
                    {question ? (
                      <Button
                        id={`edit-${box.id}`}
                        icon={<Pencil size={18} />}
                        aria-label={`Edit ${box.label}`}
                        onClick={() => setEditing(box)}
                      >
                        Edit
                      </Button>
                    ) : null}
                    <Button
                      variant="quiet"
                      iconOnly
                      icon={<ArrowUp size={20} />}
                      aria-label={`Move up: ${box.label}`}
                      aria-disabled={i === 0}
                      onClick={() => move(i, -1)}
                    />
                    <Button
                      variant="quiet"
                      iconOnly
                      icon={<ArrowDown size={20} />}
                      aria-label={`Move down: ${box.label}`}
                      aria-disabled={i === all.length - 1}
                      onClick={() => move(i, 1)}
                    />
                    <Button
                      variant="quiet"
                      iconOnly
                      icon={<Trash2 size={20} />}
                      aria-label={`Remove ${box.label}`}
                      onClick={() => setRemoving(box)}
                    />
                  </div>
                </div>
                {question ? (
                  <div className="flex flex-col items-start tgap-2 leading-snug">
                    <p className={`m-0 font-medium ${WRAP}`}>
                      <Words text={question.prompt} />
                    </p>
                    <MakeBody question={question} answerKey={keys[box.questionId]} />
                  </div>
                ) : (
                  <p className="m-0 text-muted">Its question isn't here.</p>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <div className="flex min-w-0 flex-col tgap-3 lg:sticky lg:top-20">
        <section aria-labelledby="add-heading" className={`flex flex-col tgap-2 ${CARD}`}>
          <h2 id="add-heading" tabIndex={-1} className={`m-0 font-semibold ${FOCUS_RING}`}>
            Add a question
          </h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,12rem),1fr))] tgap-1">
            {QUESTION_TYPES.map((type) => (
              <Button
                key={type}
                variant="quiet"
                icon={<TypeIcon type={type} />}
                className="justify-start! px-2! text-start"
                aria-haspopup="dialog"
                onClick={() => setAdding(type)}
              >
                {TYPE_NAMES[type]}
              </Button>
            ))}
          </div>
        </section>
        {renumbered(doc).length ? (
          <Button
            icon={<ArrowDownUp size={18} />}
            onClick={() => {
              actions.applyChanges(renumbered(open.board.workspace.store.getState().doc));
              announce("Renumbered in the order they read");
            }}
          >
            Number them in this order
          </Button>
        ) : null}
        <div className="flex flex-col tgap-2 px-1 text-(length:--mc-text-sm) leading-snug text-muted">
          <p className={`m-0 ${WRAP}`}>{SEEN_BY_STUDENTS}</p>
          <p className={`m-0 ${WRAP}`}>{NUMBERS_ONLY_IN_BOXES}</p>
        </div>
      </div>
      {editing && questions[editing.questionId] ? (
        <Editor set={open.set} id={editing.questionId} name={editing.label} onClose={() => setEditing(null)} />
      ) : null}
      {draft ? (
        <Editor
          set={open.set}
          id={draft.id}
          name="New question"
          fresh={draft}
          onSave={(question, key) => open.addQuestion(question, key)}
          onClose={() => setAdding(null)}
        />
      ) : null}
      {removing ? (
        <Confirm
          heading="Remove this question?"
          confirm="Remove it"
          onConfirm={() => {
            actions.remove([removing.id]);
            open.set.getState().drop(removing.questionId);
            announce(`Removed ${removing.label}`);
            setRemoving(null);
            const at = all.findIndex((box) => box.id === removing.id);
            const next = all[at + 1] ?? all[at - 1];
            focusIfLost(`edit-${next?.id}`, "add-heading");
          }}
          onClose={() => setRemoving(null)}
        >
          <p className={WRAP}>
            {removing.label}: {questions[removing.questionId]?.prompt}
          </p>
          <p>Its box and its answer go too.</p>
        </Confirm>
      ) : null}
    </div>
  );
}
