/** One student's ways to join: their two cards and their personal code, as equal choices. */
import { useState, type ReactNode } from "react";
import type { CardKind } from "../../../shared/join";
import { Button, Dialog } from "../../ui/base";
import { api } from "../logic/endpoints";
import { inHalves, makeCard, type PrintedCard } from "../logic/joining";
import { useAction } from "./hooks";
import { useReadOnly } from "./keeping/useReadOnly";
import { Person } from "./Person";
import { Problem, Said } from "./ui";

const CARD_KINDS: readonly { kind: CardKind; words: string; about: string }[] = [
  { kind: "own", words: "Card for their own device", about: "A printed card that works once." },
  { kind: "shared", words: "Card for shared computers", about: "A printed card they use every time." },
];

export function JoinWays({
  classId,
  student,
  onClose,
  onCard,
}: {
  classId: string;
  student: { id: string; name: string };
  onClose(): void;
  onCard(card: PrintedCard): void;
}) {
  const [code, setCode] = useState("");
  const [said, setSaid] = useState("");
  const action = useAction();
  const { off } = useReadOnly();
  const act = (words: string, what: () => Promise<unknown>) => {
    setSaid("");
    void action.run(async () => {
      await what();
      setSaid(words);
    });
  };

  return (
    <Dialog open title="Ways to join" onClose={onClose}>
      <div className="flex flex-col tgap-4">
        <Person name={student.name} />
        <p className="m-0 text-muted">All three work the same. Making a new one stops the old one of that kind.</p>
        <div className="mc-rows">
          {CARD_KINDS.map(({ kind, words, about }) => (
            <Way
              key={kind}
              words={words}
              about={about}
              busy={action.busy}
              off={off}
              what={kind === "own" ? "card for their own device" : "shared card"}
              onMake={() => void action.run(async () => onCard(await makeCard(classId, student, kind)))}
              onStop={() => act("That card no longer works.", () => api.cancelCard(classId, student.id, kind))}
            />
          ))}
          <Way
            words="Personal code"
            about="A short code of their own, which they type."
            busy={action.busy}
            off={off}
            what="personal code"
            onMake={() => void action.run(async () => setCode((await api.makeCode(classId, student.id)).code))}
            onStop={() =>
              act("That code no longer works.", async () => {
                await api.cancelCode(classId, student.id);
                setCode("");
              })
            }
          >
            {code ? (
              <div
                data-anim="collapse"
                className="flex basis-full flex-wrap items-center tgap-x-4 tgap-y-1 rounded-(--mc-radius) bg-selected px-4 py-3"
              >
                <b className="font-mono text-(length:--mc-text-xl) tracking-wider" data-testid="personal-code">
                  {inHalves(code)}
                </b>
                <span className="min-w-0 flex-1 basis-48 leading-snug">Note it down now: it can't be shown again.</span>
              </div>
            ) : null}
          </Way>
        </div>
        <Said>{said}</Said>
        <Problem failure={action.failure} />
      </div>
    </Dialog>
  );
}

/** One way to join: what it is, and making one or stopping the one they have. */
function Way({
  words,
  about,
  what,
  busy,
  off,
  onMake,
  onStop,
  children,
}: {
  words: string;
  about: string;
  /** What it is called in the buttons' names: "shared card". */
  what: string;
  busy: boolean;
  off: ReturnType<typeof useReadOnly>["off"];
  onMake(): void;
  onStop(): void;
  children?: ReactNode;
}) {
  return (
    <section aria-label={words} className="flex flex-wrap items-center justify-between tgap-x-4 tgap-y-2 py-3">
      <div className="min-w-0 flex-[1_1_13rem] leading-snug">
        <h3 className="m-0 text-(length:--mc-text-base) font-medium">{words}</h3>
        <p className="m-0 text-(length:--mc-text-sm) text-muted">{about}</p>
      </div>
      <div className="flex flex-wrap gap-(--mc-size-gap)">
        <Button variant="quiet" aria-label={`Stop the old ${what}`} aria-disabled={busy} onClick={onStop}>
          Stop the old
        </Button>
        <Button aria-label={`Make and show a ${what}`} aria-disabled={busy} onClick={onMake} {...off}>
          Make and show
        </Button>
      </div>
      {children}
    </section>
  );
}
