/** Typing a code: a personal one of one's own, or the class's with a name or a school account. */
import { useState, type FormEvent } from "react";
import { CLASS_CODE_LENGTH, normalizeCode } from "../../../../shared/join";
import { Button, Field } from "../../../ui/base";
import { signInAddress } from "../../logic/session";
import { joinWithClassCode, joinWithCode, keepCode, useStudent, type JoinProblem } from "../../logic/student";
import { NameField, PRIMARY_LINK, STACK, WRAP } from "../ui";
import { joinWords } from "./words";

/** The code as the server takes it, or none yet. */
const normalized = (typed: string) => normalizeCode(typed, CLASS_CODE_LENGTH) ?? "";

function useTry() {
  const [problem, setProblem] = useState<JoinProblem | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (what: () => Promise<JoinProblem | null>) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setProblem(await what());
    setBusy(false);
  };
  return { problem, busy, run };
}

const Words = ({ problem }: { problem: JoinProblem | null }) =>
  problem ? (
    <p role="alert" className="m-0 rounded-(--mc-radius) bg-warn-bg p-3">
      {joinWords(problem)}
    </p>
  ) : null;

export function PersonalCodeForm({ shared }: { shared: boolean }) {
  const [code, setCode] = useState("");
  const { problem, busy, run } = useTry();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(() => joinWithCode(code, shared));
  };
  return (
    <form noValidate className={STACK} onSubmit={submit}>
      <Field
        label="Your personal code"
        data-text-entry=""
        value={code}
        maxLength={20}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        onChange={(e) => setCode(e.target.value)}
      />
      <Words problem={problem} />
      <Button type="submit" variant="primary" aria-disabled={busy || !code.trim()}>
        Join with my code
      </Button>
    </form>
  );
}

/**
 * `asName`: false for someone already signed in, who asks as themselves. `google`: beside asking with a name, a school
 * account can be signed in with, taking the code typed here along.
 */
export function ClassCodeForm({
  shared,
  asName,
  google,
}: {
  shared: boolean;
  asName: boolean;
  google?: { id: string; name: string }[];
}) {
  const [code, setCode] = useState(() => useStudent.getState().typedCode);
  const [name, setName] = useState("");
  const { problem, busy, run } = useTry();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(() => joinWithClassCode(code, asName ? name : null, shared));
  };
  return (
    <form noValidate className={STACK} onSubmit={submit}>
      <Field
        label="Class code"
        data-text-entry=""
        value={code}
        maxLength={20}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        onChange={(e) => setCode(e.target.value)}
      />
      {asName ? (
        <NameField label="Your first name and last initial" value={name} maxLength={80} onChange={setName} />
      ) : null}
      <Words problem={problem} />
      <Button type="submit" variant="primary" aria-disabled={busy || !code.trim() || (asName && !name.trim())}>
        Ask to join
      </Button>
      {google?.length ? (
        <div className={`${STACK} ${WRAP}`}>
          <p className="m-0">
            Or use your school account. The first time, type the class code above, then sign in. You don't need your
            name.
          </p>
          {google.map((p) => (
            <a
              key={p.id}
              className={PRIMARY_LINK}
              href={signInAddress(p.id, shared, "/join", normalized(code))}
              onClick={() => keepCode(code)}
            >
              Sign in with {p.name}
            </a>
          ))}
        </div>
      ) : null}
    </form>
  );
}
