/** What someone sees before they are in: no server here, no internet, and signing in. */
import { useState } from "react";
import type { SignInRefusal } from "../../../shared/auth";
import { Button } from "../../ui/base";
import { loadSession, signInAddress, useSession, type Session } from "../logic/session";
import { birthYears, surely13 } from "../logic/age";
import { ShellKeyHint } from "../../ui/shell/KeyHint";
import { Problem, Screen, Select, STACK, CHECK, CHECKBOX, PRIMARY_LINK, LINK, WRAP } from "./ui";
import { UNDER_13 } from "./planWords";
import { REFUSALS } from "./words";

export function Unavailable() {
  return (
    <Screen heading="Classes aren't available here yet">
      <p>This copy of AbleMath has no classes switched on. The board works as it always has.</p>
      <p>
        <a href="/" className={LINK}>
          Back to the board
        </a>
      </p>
    </Screen>
  );
}

export function Failed({ session }: { session: Extract<Session, { status: "failed" }> }) {
  return (
    <Screen heading="Classes couldn't be opened">
      <Problem failure={session.failure} />
      <Button onClick={() => void loadSession()}>Try again</Button>
    </Screen>
  );
}

export function SignIn({
  session,
  refusal,
  returnTo,
}: {
  session: Extract<Session, { status: "signed-out" }>;
  refusal: SignInRefusal | null;
  /** Where to come back to. */
  returnTo?: Parameters<typeof signInAddress>[2];
}) {
  const [shared, setShared] = useState(false);
  const signUp = useSession((s) => s.signUp);
  return (
    <Screen
      heading="Sign in to AbleMath classes"
      notice={session.ended ? "You've been signed out. Sign in again to carry on." : ""}
    >
      {refusal ? (
        <p role="alert" className="rounded-(--mc-radius) bg-warn-bg p-3">
          {signUp && refusal === "not-invited"
            ? "There is no account for that address yet. Make a free account below."
            : REFUSALS[refusal]}
        </p>
      ) : null}
      <p>
        For teachers, and for students with a school account.
        {signUp ? "" : " Teachers need an invitation to make an account."}
      </p>
      {returnTo === "/class/copy" ? <p>Sign in to get your copy of the shared assignment.</p> : null}
      <div className={STACK}>
        <label className={CHECK}>
          <input type="checkbox" className={CHECKBOX} checked={shared} onChange={(e) => setShared(e.target.checked)} />
          <span>This is a shared computer (stay signed in for 8 hours only)</span>
        </label>
        {session.providers.length ? (
          session.providers.map((p) => (
            <a key={p.id} className={PRIMARY_LINK} href={signInAddress(p.id, shared, returnTo)}>
              Sign in with {p.name}
            </a>
          ))
        ) : (
          <p>Signing in isn't set up on this site yet.</p>
        )}
        {signUp && session.providers.length ? (
          <SignUp providers={session.providers} shared={shared} returnTo={returnTo} />
        ) : null}
        <p className="m-0">
          Students: sign in here if your teacher added your school email, or join with a class code here:{" "}
          <a href="/join" className={LINK}>
            Join your class
          </a>
        </p>
        <a href="/plans" className={LINK}>
          Plans and prices
        </a>
        <a href="/" className={LINK}>
          Back to the board
        </a>
      </div>
    </Screen>
  );
}

/**
 * A new account where sign-up is open: the year of birth first, with nothing chosen to begin with and nothing said of
 * which years are refused. The answer is kept nowhere; under 13 the class code is the way in.
 */
function SignUp({
  providers,
  shared,
  returnTo,
}: {
  providers: Extract<Session, { status: "signed-out" }>["providers"];
  shared: boolean;
  returnTo?: Parameters<typeof signInAddress>[2];
}) {
  const [asking, setAsking] = useState(false);
  const [year, setYear] = useState("");
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [missing, setMissing] = useState(false);
  return (
    <section aria-labelledby="new-heading" className={STACK}>
      <h2 id="new-heading" className="m-0 text-(length:--mc-text-lg)">
        New to AbleMath?
      </h2>
      {!asking ? (
        <Button onClick={() => setAsking(true)}>Make a free account</Button>
      ) : answer === null ? (
        <>
          <ShellKeyHint context={{ kind: "mode", mode: "signUp" }} />
          <Select
            label="What year were you born?"
            value={year}
            onChange={(value) => {
              setYear(value);
              setMissing(false);
            }}
            options={[
              { value: "", label: "Choose a year" },
              ...birthYears().map((y) => ({ value: String(y), label: String(y) })),
            ]}
          />
          {missing ? (
            <p role="alert" className="m-0 rounded-(--mc-radius) bg-warn-bg p-3">
              Choose a year first.
            </p>
          ) : null}
          <Button variant="primary" onClick={() => (year ? setAnswer(surely13(Number(year))) : setMissing(true))}>
            Continue
          </Button>
        </>
      ) : answer ? (
        providers.map((p) => (
          <a key={p.id} className={PRIMARY_LINK} href={signInAddress(p.id, shared, returnTo, "", true)}>
            Make my account with {p.name}
          </a>
        ))
      ) : (
        <>
          <p role="alert" className={`m-0 rounded-(--mc-radius) bg-warn-bg p-3 ${WRAP}`}>
            {UNDER_13}
          </p>
          <a href="/join" className={LINK}>
            Join your class
          </a>
        </>
      )}
    </section>
  );
}
