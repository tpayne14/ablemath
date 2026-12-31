/** The student's side of /join: who is here, the ways of joining, waiting to be let in, and signing out. */
import { create } from "zustand";
import type { MeBody, ProvidersBody } from "../../../shared/auth";
import { CLASS_CODE_LENGTH, normalizeCode, PERSONAL_CODE_LENGTH } from "../../../shared/join";
import type { StudentMe } from "../../../shared/replies";
import { checkName, type NameProblem } from "../../../shared/roster";
import { noteStudent, settingsNow, studentRecord, wipeStudent } from "../../persistence/studentDevice";
import { actingStudent } from "./acting";
import { failureOf, type Failure } from "./api";
import { takeCardFromAddress, type Card } from "./cardLink";
import { sendWaiting } from "./boards/outbox";
import { browserParts, studentNames } from "./boards/device";
import { api } from "./endpoints";
import { poll } from "./poll";
import { noteSite, startFailure } from "./session";
import { transportTo } from "./sync/transport";
import { sendWaitingAnswers } from "./work/answers";

export type StudentState =
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "failed"; failure: Failure }
  /**
   * `account`: someone signed in with an account and not as a student here (a teacher, or a student with a school
   * account), who may ask to join as themself. A card or a code would sign them out.
   */
  | { status: "out"; account: MeBody | null; ended: boolean }
  /**
   * Asked to join by class code, and not answered yet. `me`: already signed in as a student, asking to join another
   * class. `account`: asking as their account.
   */
  | { status: "waiting"; me: StudentMe | null; account: MeBody | null }
  /** A class of theirs as a student (/class/as) that can't be opened: over, unlinked or signed out. */
  | { status: "gone"; signedOut: boolean }
  | { status: "in"; me: StudentMe };

export interface Joining {
  state: StudentState;
  /** A card from the address or the camera, waiting for the student to say go. In memory only. */
  card: Card | null;
  /** What to say after something happened ("refused", "expired", "signed-out"). */
  said: "refused" | "expired" | "signed-out" | "unreadable-card" | null;
  /** The ways of signing in with an account on this site. */
  providers: ProvidersBody["providers"];
  /** A class code typed before signing in with an account, to fill the box with again. */
  typedCode: string;
}

export const useStudent = create<Joining>(() => ({
  state: { status: "loading" },
  card: null,
  said: null,
  providers: [],
  typedCode: "",
}));
const set = (part: Partial<Joining>) => useStudent.setState(part);

/** The settings as they were before this student changed any. */
let settingsBefore: string | null = null;
/** Set on leaving a page: "signed out" is said once by the page that follows. */
const SAID = "ablemath-join-said";
/** The class code typed before going to sign in, for the page that follows, in this tab only. */
const CODE = "ablemath-join-code";

export function keepCode(typed: string): void {
  try {
    const code = normalizeCode(typed, CLASS_CODE_LENGTH);
    if (code) sessionStorage.setItem(CODE, code);
    else sessionStorage.removeItem(CODE);
  } catch {
    // Without storage they type it again.
  }
}

function takeCode(): string {
  try {
    const code = sessionStorage.getItem(CODE);
    sessionStorage.removeItem(CODE);
    return code ?? "";
  } catch {
    return "";
  }
}

/** Where a student just let in, as their account, finds the class. */
const openAs = (studentId: string) => window.location.assign(`/class/as/${studentId}`);

/** Reads the card out of the address. Called first, and whenever the part after `#` changes. */
export function takeCard(): void {
  const found = takeCardFromAddress();
  if (found.kind === "card") set({ card: found.card, said: null });
  else if (found.kind === "unreadable") set({ said: "unreadable-card" });
}

async function signedIn(me: StudentMe) {
  await noteStudent(me.student.id, me.sharedDevice, settingsBefore);
  sendWhatWaits(me.student.id);
}

/**
 * Whatever this student left unsent on this device (changes to their boards, answers, a hand-in) goes now, not when
 * the work happens to be opened. Never waited for: the page doesn't stand still for it, and a failure only means it is
 * tried again when the work is opened or this page is next opened.
 */
function sendWhatWaits(studentId: string): void {
  void sendWaiting(
    studentNames(studentId),
    (board) => transportTo({ path: `work/${encodeURIComponent(board)}`, as: studentId, clocks: true }),
    browserParts(),
  ).catch(() => {});
  void sendWaitingAnswers(studentId).catch(() => {});
}

/** Nobody is signed in: what a student left here goes, if their time is over. */
async function signedOut(): Promise<boolean> {
  const record = studentRecord();
  if (!record) return false;
  await wipeStudent(record);
  // Whoever signs in next on this same page leaves the device as it is now.
  settingsBefore = settingsNow();
  return true;
}

/** Who is here now. */
type Found = { me: StudentMe } | { account: MeBody | null } | { gone: "signed-out" | "no-class" };

async function who(): Promise<Found> {
  const acting = actingStudent();
  try {
    return { me: await api.studentMe() };
  } catch (caught) {
    const failure = failureOf(caught);
    if (failure === "signed_out") return acting ? { gone: "signed-out" } : { account: null };
    // Signed in, but not a student: an account.
    if (failure === "not_found") {
      if (acting) return { gone: "no-class" };
      try {
        return { account: await api.me() };
      } catch {
        return { account: null };
      }
    }
    throw caught;
  }
}

/** A request this browser made that is still waiting, or has just been answered. */
async function askedBefore() {
  try {
    return await api.waitingAnswer();
  } catch (caught) {
    if (failureOf(caught) === "not_found") return null;
    throw caught;
  }
}

export async function loadStudent(): Promise<void> {
  takeCard();
  if (!studentRecord()) settingsBefore = settingsNow();
  const code = takeCode();
  try {
    const said = sessionStorage.getItem(SAID);
    sessionStorage.removeItem(SAID);
    if (said === "signed-out") set({ said: "signed-out" });
  } catch {
    // Without storage nothing is said.
  }
  try {
    const site = await api.providers();
    noteSite(site);
    set({ providers: site.providers });
  } catch (caught) {
    const session = startFailure(failureOf(caught));
    set({
      state: session.status === "unavailable" ? session : { status: "failed", failure: failureOf(caught) },
    });
    return;
  }
  await refresh();
  // Back from signing in with an account: the code they typed first is asked with, if they are in no class yet.
  const { state } = useStudent.getState();
  if (code) set({ typedCode: code });
  if (code && state.status === "out" && state.account && !state.account.studentIn?.length) {
    await joinWithClassCode(code, null, false);
  }
}

let looking: Promise<void> = Promise.resolve();

/**
 * Looks again at who is here and whether anything is waiting. One look at a time: several parts of the page notice a
 * sign-in ending at once (the sign-in check, the work list), and a second look must not undo what the first said.
 */
export function refresh(): Promise<void> {
  looking = looking.then(look);
  return looking;
}

async function look(): Promise<void> {
  try {
    let found = await who();
    const answer = await askedBefore();
    if (answer?.status === "admitted") {
      // Let in as their account: the student they are now may be another than the one this page is.
      if (answer.studentId && answer.studentId !== actingStudent()) return openAs(answer.studentId);
      found = await who();
    }
    if (answer?.status === "refused") set({ said: "refused" });
    if ("me" in found) {
      await signedIn(found.me);
      set({
        state:
          answer?.status === "waiting"
            ? { status: "waiting", me: found.me, account: null }
            : { status: "in", me: found.me },
      });
      return;
    }
    if ("gone" in found) {
      // Signed out: what was kept here goes, as for any student. Still signed in, it is only this class.
      if (found.gone === "signed-out") await signedOut();
      set({ state: { status: "gone", signedOut: found.gone === "signed-out" } });
      return;
    }
    const { account } = found;
    if (answer?.status === "waiting") {
      set({ state: { status: "waiting", me: null, account } });
      return;
    }
    // The first look cleared the device; one straight after it still says the sign-in ended. An account signed in
    // here is no student's sign-in ended.
    const before = useStudent.getState().state;
    const ended = !account && ((await signedOut()) || (before.status === "out" && before.ended));
    set({ state: { status: "out", account, ended } });
  } catch (caught) {
    set({ state: { status: "failed", failure: failureOf(caught) } });
  }
}

/** Why a try didn't work. */
export type JoinProblem = "wrong-card" | "wrong-code" | "no-such-class" | "not-a-code" | NameProblem | Failure;

const problem = (caught: unknown, notFound: JoinProblem): JoinProblem => {
  const failure = failureOf(caught);
  return failure === "not_found" ? notFound : failure;
};

/**
 * `shared` is the student's answer for an own-device card. A shared card is never asked about: it is a shared sign-in.
 */
export async function joinWithCard(card: Card, shared: boolean): Promise<JoinProblem | null> {
  try {
    await api.joinWithCard(card.secret, card.own ? shared : true);
  } catch (caught) {
    return problem(caught, "wrong-card");
  }
  set({ card: null, said: null });
  await refresh();
  return null;
}

export async function joinWithCode(typed: string, shared: boolean): Promise<JoinProblem | null> {
  const code = normalizeCode(typed, PERSONAL_CODE_LENGTH);
  if (!code) return "not-a-code";
  try {
    await api.joinWithCode(code, shared);
  } catch (caught) {
    return problem(caught, "wrong-code");
  }
  set({ said: null });
  await refresh();
  return null;
}

/** `name` null: a signed-in student asking to join another class as themselves. */
export async function joinWithClassCode(
  typed: string,
  name: string | null,
  shared: boolean,
): Promise<JoinProblem | null> {
  const code = normalizeCode(typed, CLASS_CODE_LENGTH);
  if (!code) return "not-a-code";
  let checked: string | undefined;
  if (name !== null) {
    const result = checkName(name);
    if ("problem" in result) return result.problem;
    checked = result.name;
  }
  try {
    await api.askToJoin(code, shared, checked);
  } catch (caught) {
    return problem(caught, "no-such-class");
  }
  const { state } = useStudent.getState();
  set({
    said: null,
    state: {
      status: "waiting",
      me: state.status === "in" ? state.me : null,
      account: state.status === "out" ? state.account : null,
    },
  });
  return null;
}

/** While waiting: asks for the teacher's answer every few seconds the page is on screen. */
export function watchWaiting(): () => void {
  return poll(
    async () => {
      const answer = await askedBefore();
      if (answer?.status === "waiting") return;
      if (answer === null) set({ said: "expired" });
      if (answer?.status === "refused") set({ said: "refused" });
      // Taking the answer used it up: where to go is in it.
      if (answer?.studentId && answer.studentId !== actingStudent()) return openAs(answer.studentId);
      await refresh();
    },
    { every: 3000 },
  );
}

export async function stopWaiting(): Promise<void> {
  await api.stopWaiting();
  await refresh();
}

/** While signed in: notices a sign-in that has run out or been ended by a teacher. */
export function watchSignedIn(): () => void {
  return poll(
    async () => {
      try {
        await api.studentMe();
      } catch (caught) {
        const failure = failureOf(caught);
        if (failure !== "signed_out" && failure !== "not_found") throw caught;
        await refresh();
      }
    },
    { every: 30_000 },
  );
}

export async function confirmNotice(): Promise<Failure | null> {
  try {
    await api.confirmNotice();
  } catch (caught) {
    return failureOf(caught);
  }
  await refresh();
  return null;
}

/** Ends the sign-in, clears this student's things, and starts the page afresh so nothing stays in memory. */
export async function signOutStudent(): Promise<Failure | null> {
  try {
    await api.signOut();
  } catch (caught) {
    // Still signed in: saying otherwise would leave the next person signed in as them.
    return failureOf(caught);
  }
  const record = studentRecord();
  if (record) await wipeStudent(record);
  // Signing out of an account's class is signing the account out: its own pages say so.
  if (actingStudent()) window.location.replace("/class");
  else {
    try {
      sessionStorage.setItem(SAID, "signed-out");
    } catch {
      // Without storage nothing is said.
    }
    window.location.replace("/join");
  }
  return null;
}

/** Another tab cleared this device: if it was this tab's student, this page is stale. */
export function staleHere(): boolean {
  const { state } = useStudent.getState();
  const me = state.status === "in" || state.status === "waiting" ? state.me : null;
  return me !== null && studentRecord()?.id !== me.student.id;
}
