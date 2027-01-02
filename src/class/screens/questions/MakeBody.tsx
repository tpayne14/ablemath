/** A question as the teacher sees it on the board while making it: what students will get, and what is right. */
import { Check, Circle } from "lucide-react";
import type { ReactNode } from "react";
import type { Key, Question } from "../../../../shared/questions";
import { MathText, Words } from "./parts";
import { pointWords } from "./words";

const LIST = "m-0 flex list-none flex-col gap-1 p-0";

function Right({ children }: { children: ReactNode }) {
  return (
    <p className="m-0 flex items-baseline gap-2">
      <Check size={16} aria-hidden="true" className="shrink-0 translate-y-0.5 text-ok" />
      <span className="min-w-0 [overflow-wrap:anywhere]">Right answer: {children}</span>
    </p>
  );
}

function Picks({ choices, correct }: { choices: { id: string; text: string }[]; correct: string[] }) {
  return (
    <ul className={LIST}>
      {choices.map((c) => (
        <li key={c.id} className={`flex items-baseline gap-2 ${correct.includes(c.id) ? "font-medium" : ""}`}>
          {correct.includes(c.id) ? (
            <Check size={16} aria-hidden="true" className="shrink-0 translate-y-0.5 text-ok" />
          ) : (
            <Circle size={16} aria-hidden="true" className="shrink-0 translate-y-0.5 text-muted" />
          )}
          <span className="min-w-0">
            <Words text={c.text} />
            {correct.includes(c.id) ? <span className="text-muted"> (right)</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function MakeBody({ question, answerKey: key }: { question: Question; answerKey: Key | undefined }) {
  const math = () => (
    <Right>
      <MathText latex={key?.answer ?? ""} />
      {key?.form === "exact" ? " (written exactly so)" : ""}
    </Right>
  );
  switch (question.type) {
    case "number":
      return math();
    case "open":
      return <p className="m-0 text-muted">Students write an answer. You look at it.</p>;
    case "choice":
      return <Picks choices={question.choices} correct={key?.correct ?? []} />;
    case "geometry":
      return question.labels ? <Picks choices={question.labels} correct={key?.correct ?? []} /> : math();
    case "steps":
      return (
        <>
          <p className="m-0">
            Start: <MathText latex={question.given} />
          </p>
          {math()}
        </>
      );
    case "graph":
      return (
        <Right>
          {key?.line !== undefined ? (
            <>
              any points on <MathText latex={key.line} />
            </>
          ) : (
            (key?.points ?? []).map(pointWords).join(", ")
          )}
        </Right>
      );
    case "table":
      return (
        <div className="w-full overflow-x-auto">
          <table className="border-collapse">
            <thead>
              <tr>
                {question.columns.map((c, i) => (
                  <th
                    key={i}
                    scope="col"
                    className="border border-solid border-line bg-surface-2 px-3 py-1.5 text-start font-semibold"
                  >
                    <Words text={c} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {question.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => (
                    <td key={c} className="border border-solid border-line px-3 py-1.5">
                      {cell !== null ? (
                        <Words text={cell} />
                      ) : (
                        <span className="inline-flex items-baseline gap-1.5 font-medium">
                          <Check size={16} aria-hidden="true" className="shrink-0 translate-y-0.5 text-ok" />
                          {key?.cells?.[`${r},${c}`]}
                          <span className="sr-only"> (the student fills this)</span>
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "match":
      return (
        <ul className={LIST}>
          {question.items.map((item) => (
            <li key={item.id}>
              <Words text={item.text} /> goes with{" "}
              <Words text={question.targets.find((t) => t.id === key?.pairs?.[item.id])?.text ?? ""} />
            </li>
          ))}
        </ul>
      );
  }
}
