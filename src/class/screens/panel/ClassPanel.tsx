/**
 * The small class panel over a teacher's own board (docs/phase3-plan.md, "The class page"): who is stuck or away,
 * pausing the screens, and the way to the class page. Only for a signed-in teacher with a license: opened without
 * one, it goes to the page that says what the paid version is. In the class's room only while it is open.
 */
import { useEffect, useState, type ReactNode, type RefObject } from "react";
import { ArrowRight, Hand, LogOut, Pause, Play } from "lucide-react";
import { useStore } from "zustand";
import type { MeBody } from "../../../../shared/auth";
import type { ClassBody } from "../../../../shared/classes";
import type { StaffState } from "../../../../shared/live";
import { LICENSE_PATH } from "../../../persistence/teacherDevice";
import { Button, Drawer } from "../../../ui/base";
import { FOCUS_RING, ICON, TARGET, TRANSITION } from "../../../ui/base/styles";
import { failureOf, type Failure } from "../../logic/api";
import { forgetMe, rememberMe } from "../../logic/boards/identity";
import { api } from "../../logic/endpoints";
import { licensed } from "../../logic/license";
import { openLive } from "../../logic/live/live";
import { wallTiles } from "../../logic/live/wall";
import { keepFresh } from "../../logic/marking/watch";
import { may } from "../../logic/permissions";
import { useAction, useLoad } from "../hooks";
import { Banner, Loading, Problem, Select, WRAP } from "../ui";
import { PANEL } from "./words";

export interface ClassPanelProps {
  onClose(): void;
  /** The Class button, which gets focus back. */
  returnFocus: RefObject<HTMLElement | null>;
  /** Where it sits: as the Board panel does (a bottom sheet on a phone, floating otherwise). */
  phoneClassName?: string;
  floatingClassName: string;
  inert?: boolean;
}

export default function ClassPanel(props: ClassPanelProps) {
  const [me, setMe] = useState<MeBody | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  useEffect(() => {
    let gone = false;
    void api.me().then(
      (now) => {
        if (gone) return;
        rememberMe(now);
        if (licensed(now)) setMe(now);
        else window.location.assign(LICENSE_PATH);
      },
      (caught: unknown) => {
        const why = failureOf(caught);
        if (gone) return;
        // Signed out here (a student's sign-in is "not found" to a teacher's question).
        if (why === "signed_out" || why === "not_found") {
          forgetMe();
          window.location.assign(LICENSE_PATH);
        } else setFailure(why);
      },
    );
    return () => {
      gone = true;
    };
  }, []);
  return (
    <Drawer
      open
      id="class-panel"
      title={PANEL.title}
      onClose={props.onClose}
      floating={!props.phoneClassName}
      floatingClassName={props.floatingClassName}
      className={props.phoneClassName ?? ""}
      // Nothing in it shrinks: it scrolls.
      bodyClassName="flex flex-col gap-4 p-4 [&>*]:shrink-0"
      returnFocus={props.returnFocus}
      inert={props.inert}
    >
      {me ? <Classes me={me} /> : failure ? <Problem failure={failure} /> : <Waiting />}
    </Drawer>
  );
}

function Waiting() {
  return (
    <>
      <p className="sr-only">{PANEL.loading}</p>
      <Loading rows={2} />
    </>
  );
}

/** A way on, the width of the panel: its words, and an arrow at the end. */
const ONWARD = `-mx-3 flex items-center justify-between gap-3 rounded-(--mc-radius) px-3 font-medium text-fg no-underline hover:bg-surface-2 ${TARGET} ${TRANSITION} ${FOCUS_RING}`;

function Classes({ me }: { me: MeBody }) {
  const { data, failure, reload } = useLoad("panel-classes", api.classes);
  const [picked, setPicked] = useState<string | null>(null);
  const open = data?.classes.filter((c) => may(c).live) ?? [];
  const c = open.find((one) => one.id === picked) ?? open[0];
  return (
    <>
      <Problem failure={failure} onRetry={() => void reload()} />
      {open.length > 1 ? (
        <Select
          label={PANEL.pick}
          value={c!.id}
          onChange={setPicked}
          options={open.map((one) => ({ value: one.id, label: one.name }))}
        />
      ) : null}
      {c ? <Lesson key={c.id} me={me} c={c} named={open.length > 1} /> : null}
      {data && !c ? <p className="m-0 text-muted">{PANEL.none}</p> : null}
      {data || failure ? null : <Waiting />}
      {/* Real links: the class area is a page of its own. */}
      <nav
        aria-label={PANEL.classes}
        className="flex flex-col gap-(--mc-size-gap) border-0 border-t border-solid border-line pt-2"
      >
        {c ? (
          <a href={`/class/${c.id}/live`} className={ONWARD}>
            {PANEL.open}
            <ArrowRight size={18} aria-hidden="true" className="shrink-0 text-muted rtl:-scale-x-100" />
          </a>
        ) : null}
        <a href="/class" className={ONWARD}>
          {PANEL.classes}
          <ArrowRight size={18} aria-hidden="true" className="shrink-0 text-muted rtl:-scale-x-100" />
        </a>
      </nav>
    </>
  );
}

/** `named`: the list of classes above already says which one this is. */
function Lesson({ me, c, named }: { me: MeBody; c: ClassBody; named: boolean }) {
  const [live, setLive] = useState<ReturnType<typeof openLive> | null>(null);
  useEffect(() => {
    const room = openLive({ classId: c.id, as: me.user.id });
    // Set after the effect, so nothing is rendered in the middle of it.
    queueMicrotask(() => setLive(room));
    return () => room.stop();
  }, [c.id, me.user.id]);
  return (
    <>
      {named ? null : <h3 className={`m-0 text-(length:--mc-text-base) leading-snug ${WRAP}`}>{c.name}</h3>}
      {live ? <Now live={live} userId={me.user.id} c={c} /> : null}
    </>
  );
}

/** How many, with its picture; `calls`: someone is waiting for the teacher. */
function Count({ icon, words, calls = false }: { icon: ReactNode; words: string; calls?: boolean }) {
  return (
    <p
      className={`m-0 flex min-w-32 flex-1 items-center gap-2.5 rounded-(--mc-radius) px-3 py-2.5 font-semibold tabular-nums ${
        calls ? "bg-warn-bg" : "bg-surface-2"
      }`}
    >
      <span aria-hidden="true" className={`${ICON} ${calls ? "text-warn" : "text-muted"}`}>
        {icon}
      </span>
      {words}
    </p>
  );
}

function Now({ live, userId, c }: { live: ReturnType<typeof openLive>; userId: string; c: ClassBody }) {
  const room = useStore(live.store, (s) => (s.room?.role === "staff" ? (s.room as StaffState) : null));
  const roster = useLoad(c.id, () => api.students(c.id));
  const { reload } = roster;
  useEffect(() => keepFresh(reload), [reload]);
  const action = useAction();
  if (!room || !roster.data) {
    return roster.failure ? <Problem failure={roster.failure} onRetry={() => void reload()} /> : null;
  }
  const tiles = wallTiles(roster.data.students, [], room.students);
  const stuck = tiles.filter((t) => t.presence === "stuck");
  const away = tiles.filter((t) => t.presence === "away").length;
  return (
    <>
      {away === tiles.length ? (
        <p className="m-0 text-muted">{PANEL.nobody}</p>
      ) : (
        <div>
          <div className="flex flex-wrap gap-2">
            <Count icon={<Hand />} words={PANEL.stuck(stuck.length)} calls={stuck.length > 0} />
            <Count icon={<LogOut />} words={PANEL.away(away)} />
          </div>
          {stuck.length ? (
            <ul data-anim="collapse" className="m-0 mt-2 flex list-none flex-col gap-1 p-0 px-3">
              {stuck.map((t) => (
                <li key={t.studentId} className={WRAP}>
                  {t.name}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
      {room.paused ? (
        <div data-anim="collapse">
          <Banner tone="info">{PANEL.paused}</Banner>
        </div>
      ) : null}
      <Button
        className="w-full"
        variant={room.paused ? "primary" : "default"}
        icon={room.paused ? <Play size={18} /> : <Pause size={18} />}
        aria-disabled={action.busy}
        onClick={() => void action.run(() => api.livePause(userId, c.id, !room.paused, ""))}
      >
        {room.paused ? PANEL.resume : PANEL.pause}
      </Button>
      <Problem failure={action.failure} />
    </>
  );
}
