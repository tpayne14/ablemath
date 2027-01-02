/**
 * Cards to print, one student or a whole class. They exist only while this is on screen: the secrets in them can't be
 * asked for again, and are kept nowhere. Printing shows the sheet alone (src/index.css).
 */
import { Printer } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "../../ui/base";
import { FOCUS_RING } from "../../ui/base/styles";
import type { PrintedCard } from "../logic/joining";
import { QrPicture } from "./QrPicture";
import { Banner, WRAP } from "./ui";

const WHOSE = {
  own: "For your own device. It works once.",
  shared: "For shared computers. Keep it safe: it works every time.",
} as const;

export function CardSheet({ cards, className, onDone }: { cards: PrintedCard[]; className: string; onDone(): void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section data-card-sheet aria-labelledby="sheet-heading" className="flex flex-col tgap-3">
      <div data-print="hide" className="flex flex-col tgap-3">
        <div className="flex flex-wrap items-center justify-between tgap-x-4 tgap-y-2">
          <h2
            id="sheet-heading"
            ref={heading}
            tabIndex={-1}
            className={`m-0 text-(length:--mc-text-lg) font-semibold ${FOCUS_RING}`}
          >
            Cards to print
          </h2>
          <span className="flex flex-wrap tgap-2">
            <Button variant="quiet" onClick={onDone}>
              Done
            </Button>
            <Button variant="primary" icon={<Printer size={18} />} onClick={() => window.print()}>
              Print
            </Button>
          </span>
        </div>
        <Banner tone="info">
          Print these now: they can't be shown again. Any older card of the same kind has stopped working.
        </Banner>
      </div>
      {cards.length === 0 ? <p className="m-0">There are no students in this class yet.</p> : null}
      <ul
        aria-label="Cards"
        className={`mc-cards m-0 list-none ${cards.length ? "grid" : "hidden"} grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] tgap-0 rounded-(--mc-radius-lg) border border-solid border-line bg-raised p-5 shadow-(--mc-shadow-card)`}
      >
        {cards.map((card) => (
          <li
            key={card.studentId}
            className={`flex break-inside-avoid flex-col items-center tgap-2 border border-dashed border-border p-5 text-center leading-snug ${WRAP}`}
          >
            <b className="text-(length:--mc-text-lg)">{card.name}</b>
            <span>{className}</span>
            <QrPicture text={card.link} label={`QR code for ${card.name}`} />
            <span>On the joining page of AbleMath, choose Scan my card.</span>
            <span>{WHOSE[card.kind]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
