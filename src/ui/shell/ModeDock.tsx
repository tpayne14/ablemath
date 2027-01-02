import { Trash2 } from "lucide-react";
import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { ToolButton, Tooltip } from "../base";
import { setRef } from "../base/behaviour";
import { BUTTON_BASE, HOVER, ICON, ISLAND, PRESSED, UNAVAILABLE } from "../base/styles";
import { useShortWindow } from "./useShortWindow";

/** Extra attributes a tool's button takes: handlers (a drag onto the board) and `data-*` hooks for specs. */
export type ModeButtonProps = Omit<
  ComponentPropsWithoutRef<"button">,
  "children" | "aria-pressed" | "aria-label" | "onClick" | "type"
> &
  Record<`data-${string}`, string | undefined>;

/** The button's props without `title`, which is shown as a tooltip and not as the browser's own. */
function withoutTitle(props: ModeButtonProps | undefined): ModeButtonProps | undefined {
  if (!props) return props;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { title, ...rest } = props;
  return rest;
}

export interface ModeTool {
  /** What `active` and `onSelect` call it. */
  id: string;
  /** Its name, read aloud and shown in its tooltip. */
  label: string;
  icon: ReactNode;
  /** Its key ("S"), shown in the tooltip. */
  key?: string;
  /** Pressed on its own (a toggle such as Sliders), instead of by being the active tool. */
  pressed?: boolean;
  /** Called after a plain click (default: `onSelect(id)` on the dock). */
  onPress?: (event: { detail: number }) => void;
  /** Handlers and `data-*` attributes for the button (`data-geometry-tool`). */
  buttonProps?: ModeButtonProps;
  disabled?: boolean;
}

export interface ModeFlyout {
  /** The flyout's name ("Constructions"); its button reads "Constructions: angle bisector". */
  flyout: string;
  members: readonly ModeTool[];
  /** `data-*` attributes for the flyout's button (`construct-button`), and its test id. A function gets the member it stands for now. */
  buttonProps?: ModeButtonProps | ((chosen: ModeTool) => ModeButtonProps);
  /** Raised by the mode (a key) to open the flyout: it opens, with focus in it, each time this number changes. */
  openSignal?: number;
  /** Asked before the button acts on a click: true skips it (a press that was a drag of the chosen member). */
  skipPress?: () => boolean;
  /** The flyout's `data-testid` (`construct-menu`). */
  menuTestId?: string;
  /** Shown instead of the last member's own icon (rarely needed). */
  icon?: ReactNode;
}

export type ModeDockItem = ModeTool | ModeFlyout;

const isFlyout = (item: ModeDockItem): item is ModeFlyout => "flyout" in item;

export interface ModeDockProps {
  /** "Geometry tools": the `<nav>`'s name. */
  label: string;
  groups: readonly (readonly ModeDockItem[])[];
  /** The tool in use. */
  active: string;
  onSelect(id: string, byKeyboard: boolean): void;
  /** Shown over the dock's own `data-testid`. */
  testId?: string;
  className?: string;
  /** Raised by the mode (the Select or Move key) to put away a flyout opened without choosing its tool. */
  resetSignal?: number;
  /** Told whether a flyout is showing, for the mode's key hint. */
  onFlyoutChange?(open: boolean): void;
  /** The dock's own props, such as a ref for the sidebar's drop target. */
  navProps?: ModeButtonProps;
  navRef?: React.Ref<HTMLElement>;
  /** While something that can be thrown away is dragged: the dock is where it goes, and says so. */
  drop?: { label: string; over: boolean } | null;
}

/**
 * The mode dock (docs/modes-plan.md, Step 1): a mode's own tools as one island at the bottom center, the same
 * look and behavior as the board's tool dock. Icons with a tooltip, or with Accessible sizes the name under each.
 * Similar tools share a flyout: the button shows the member last used, and choosing it opens the flyout in a row
 * of its own above the dock, which stays until a different kind of tool is chosen (Escape closes it too). The row's
 * room is always kept, so the graph or figure above never moves or is covered. On a short window (large text) it
 * shows in the dock itself instead, beside its button, and the dock scrolls. Arrow Up on the button opens it,
 * Tab goes on into it (it follows the button in order) and the arrow keys move in it. The dock is centered when it
 * fits and scrolls sideways when it doesn't.
 */
export function ModeDock({
  label,
  groups,
  active,
  onSelect,
  testId,
  className = "",
  resetSignal = 0,
  onFlyoutChange,
  navProps,
  navRef,
  drop = null,
}: ModeDockProps) {
  // The member each flyout stands for: the last one used, the first to start.
  const [last, setLast] = useState<Record<string, string>>({});
  // A flyout opened without its tool being in hand (a key placed a piece at once), and one closed with Escape.
  const [peek, setPeek] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  // Which flyout takes the focus once it shows.
  const [focusIn, setFocusIn] = useState<string | null>(null);
  const [seen, setSeen] = useState({ active, reset: resetSignal });
  const nav = useRef<HTMLElement | null>(null);
  const short = useShortWindow();
  const flyouts = groups.flat().filter(isFlyout);
  for (const item of flyouts)
    if (item.members.some((m) => m.id === active) && last[item.flyout] !== active)
      setLast((prev) => ({ ...prev, [item.flyout]: active }));
  // The tool or the mode's signal changed: what was opened or closed by hand no longer holds.
  if (seen.active !== active || seen.reset !== resetSignal) {
    setSeen({ active, reset: resetSignal });
    setPeek(null);
    setDismissed(false);
  }
  const shown =
    peek ?? (dismissed ? null : (flyouts.find((f) => f.members.some((m) => m.id === active))?.flyout ?? null));
  const open = (name: string, focus: boolean) => {
    setPeek(name);
    setDismissed(false);
    if (focus) setFocusIn(name);
  };
  const close = () => {
    setPeek(null);
    setDismissed(true);
  };
  const isOpen = shown !== null;
  useEffect(() => onFlyoutChange?.(isOpen), [isOpen, onFlyoutChange]);

  useEffect(() => {
    nav.current
      ?.querySelector<HTMLElement>("[aria-pressed=true]")
      ?.scrollIntoView?.({ inline: "nearest", block: "nearest" });
  }, [active]);

  const divider = <span aria-hidden="true" className="mx-1 my-1.5 w-px shrink-0 self-stretch bg-line" />;
  return (
    // On a phone the zoom column stands at the left of the dock and its flyouts, not over them.
    <div className="relative z-(--mc-z-dock) flex w-full min-w-0 flex-col items-center gap-(--mc-size-gap) max-md:ps-[calc(var(--mc-size-target)+0.5rem)]">
      {/* Keeps the flyouts' room, the tallest of them, whether one shows or not, so nothing above moves. */}
      {flyouts.length && !short ? (
        <div aria-hidden="true" data-testid="mode-flyout-room" className="invisible grid w-full justify-items-center">
          {flyouts.map((f) => (
            <div key={f.flyout} className={`${TRAY} [grid-area:1/1]`}>
              {f.members.map((m) => (
                <span key={m.id} className={TRAY_ITEM}>
                  <span className={ICON}>{m.icon}</span>
                  <span className="max-md:sr-only">{m.label}</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      ) : null}
      {/* One cell for both: where to drop lies over the dock. (Not a positioned box: a flyout is placed from above.) */}
      <div className="grid max-w-full min-w-0 grid-cols-[minmax(0,1fr)] justify-items-center *:[grid-area:1/1]">
        <nav
          {...navProps}
          ref={(el) => {
            nav.current = el;
            setRef(navRef, el);
          }}
          aria-label={label}
          data-floating-bar=""
          data-testid={testId}
          className={`${ISLAND} max-w-full overflow-x-auto ${drop ? "pointer-events-none" : ""} ${className}`}
        >
          <div role="group" aria-label={label} className="flex w-max items-center gap-(--mc-size-gap)">
            {groups.map((group, g) => (
              <Fragment key={g}>
                {g ? divider : null}
                {group.map((item) =>
                  isFlyout(item) ? (
                    <FlyoutButton
                      key={item.flyout}
                      item={item}
                      active={active}
                      chosen={item.members.find((m) => m.id === last[item.flyout]) ?? item.members[0]!}
                      onSelect={onSelect}
                      shown={shown === item.flyout}
                      beside={short}
                      takeFocus={focusIn === item.flyout}
                      onFocused={() => setFocusIn(null)}
                      onOpen={(focus) => open(item.flyout, focus)}
                      onClose={close}
                    />
                  ) : (
                    <ToolItem
                      key={item.id}
                      tool={item}
                      active={active}
                      onSelect={onSelect}
                      // A toggle (Sliders) is not another kind of tool.
                      onChoose={item.pressed === undefined ? () => setPeek(null) : undefined}
                    />
                  ),
                )}
              </Fragment>
            ))}
          </div>
        </nav>
        {drop ? (
          <div
            aria-hidden="true"
            data-anim="fade"
            data-testid="mode-drop"
            data-over={drop.over ? "" : undefined}
            className={`pointer-events-none relative z-10 flex w-full items-center justify-center gap-2 rounded-(--mc-radius-lg) border-2 border-danger px-2 text-center leading-tight font-semibold transition-colors ${
              drop.over ? "border-solid bg-danger text-bg" : "border-dashed bg-danger-bg text-danger"
            }`}
          >
            <Trash2 size={20} className="shrink-0" />
            {drop.label}
          </div>
        ) : null}
      </div>
    </div>
  );
}

// The dock's island with less padding: its row costs the graph or figure as little height as it can.
const TRAY = `${ISLAND.replace("p-1.5", "p-1")} max-w-full overflow-x-auto`;
const TRAY_ITEM = [
  BUTTON_BASE,
  "min-h-(--mc-size-target-key) min-w-(--mc-size-target-key) shrink-0 gap-2 px-2 whitespace-nowrap",
  "border-transparent bg-transparent text-(length:--mc-text-sm) text-fg touch-none select-none",
].join(" ");

/** Where a flyout goes: in the room above the dock, or in the dock; either way after its button in the order. */
function Place({ beside, children }: { beside: boolean; children: ReactNode }) {
  return beside ? (
    children
  ) : (
    <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center max-md:start-[calc(var(--mc-size-target)+0.5rem)]">
      {children}
    </div>
  );
}

function ToolItem({
  tool,
  active,
  onSelect,
  onChoose,
}: {
  tool: ModeTool;
  active: string;
  onSelect: ModeDockProps["onSelect"];
  onChoose?: () => void;
}) {
  // How it was pressed: a keyboard press arrives as a click with no pointer (detail 0).
  const detail = useRef(1);
  return (
    <ToolButton
      look="dock"
      nameBySize
      label={tool.label}
      icon={tool.icon}
      pressed={tool.pressed ?? active === tool.id}
      shortcut={tool.key}
      aria-keyshortcuts={tool.key}
      disabled={tool.disabled}
      className="shrink-0 touch-none select-none"
      {...tool.buttonProps}
      onClick={(e) => {
        detail.current = e.detail;
      }}
      onSelect={() => {
        onChoose?.();
        if (tool.onPress) tool.onPress({ detail: detail.current });
        else onSelect(tool.id, detail.current === 0);
      }}
    />
  );
}

function FlyoutButton({
  item,
  active,
  chosen,
  onSelect,
  shown,
  beside,
  takeFocus,
  onFocused,
  onOpen,
  onClose,
}: {
  item: ModeFlyout;
  active: string;
  chosen: ModeTool;
  onSelect: ModeDockProps["onSelect"];
  shown: boolean;
  /** The flyout shows in the dock, after its button, not in a row above. */
  beside: boolean;
  takeFocus: boolean;
  onFocused(): void;
  onOpen(focus: boolean): void;
  onClose(): void;
}) {
  // How it was pressed: a keyboard press arrives as a click with no pointer (detail 0).
  const detail = useRef(1);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const tray = useRef<HTMLDivElement>(null);
  const id = useId();
  const inside = item.members.some((m) => m.id === active);

  useEffect(() => {
    if (!shown || !takeFocus) return;
    tray.current?.querySelector<HTMLElement>(`[data-member="${chosen.id}"]`)?.focus();
    onFocused();
  });
  // In the dock, which scrolls: what was opened is brought into view.
  useEffect(() => {
    if (shown && beside) tray.current?.scrollIntoView?.({ inline: "nearest", block: "nearest" });
  }, [shown, beside]);
  // Opens when the mode raises its signal (a key): the state is adjusted while rendering, as React advises.
  const [seen, setSeen] = useState(item.openSignal ?? 0);
  if (item.openSignal !== undefined && item.openSignal !== seen) {
    setSeen(item.openSignal);
    onOpen(true);
  }

  const escape = (e: KeyboardEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onClose();
    trigger.current?.focus();
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") return escape(e);
    const options = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-member]")];
    const at = options.indexOf(e.target as HTMLElement);
    const n = options.length;
    const to = {
      ArrowRight: at + 1,
      ArrowDown: at + 1,
      ArrowLeft: at + n - 1,
      ArrowUp: at + n - 1,
      Home: 0,
      End: n - 1,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    options[to % n]?.focus();
  };

  const choose = (m: ModeTool, byKeyboard: boolean) => {
    // Already in hand: nothing to do (choosing it again would put it down).
    if (active === m.id) return;
    if (m.onPress) m.onPress({ detail: byKeyboard ? 0 : 1 });
    else onSelect(m.id, byKeyboard);
  };

  return (
    <>
      <ToolButton
        ref={trigger}
        look="dock"
        nameBySize
        label={`${item.flyout}: ${chosen.label.toLowerCase()}`}
        icon={
          <span className="relative inline-flex">
            {item.icon ?? chosen.icon}
            <span
              aria-hidden="true"
              className="absolute -right-1.5 -bottom-1 size-0 border-4 border-solid border-transparent border-r-current border-b-current opacity-70"
            />
          </span>
        }
        pressed={inside}
        shortcut={chosen.key}
        aria-expanded={shown}
        aria-controls={shown ? id : undefined}
        className="shrink-0"
        {...(typeof item.buttonProps === "function" ? item.buttonProps(chosen) : item.buttonProps)}
        // Open without its tool in hand: Escape closes the flyout, not the mode.
        data-mode-flyout={shown && !inside ? "" : undefined}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") {
            e.preventDefault();
            onOpen(true);
          } else if (e.key === "Escape" && shown && !inside) escape(e);
        }}
        onClick={(e) => {
          detail.current = e.detail;
        }}
        onSelect={() => {
          if (item.skipPress?.()) return;
          const byKeyboard = detail.current === 0;
          // Not in use: the member last used is chosen. In use: from the keyboard, on into its flyout.
          onOpen(inside && byKeyboard);
          if (!inside) onSelect(chosen.id, byKeyboard);
        }}
      />
      {shown ? (
        <Place beside={beside}>
          {/* Arrow keys and Escape are caught here as they bubble from its buttons. */}
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
          <div
            ref={tray}
            id={id}
            role="group"
            aria-label={item.flyout}
            data-mode-flyout=""
            data-anim="rise"
            data-floating-bar=""
            data-testid={item.menuTestId ?? "mode-flyout"}
            onKeyDown={onKey}
            className={beside ? "flex shrink-0 gap-(--mc-size-gap) rounded-(--mc-radius) border border-line" : TRAY}
          >
            {item.members.map((m) => (
              <Tooltip key={m.id} label={m.buttonProps?.title}>
                <button
                  type="button"
                  data-member={m.id}
                  aria-pressed={active === m.id}
                  aria-keyshortcuts={m.key}
                  aria-disabled={m.disabled || undefined}
                  data-testid={m.buttonProps?.["data-testid"]}
                  {...withoutTitle(m.buttonProps)}
                  onClick={(e) => (m.disabled ? undefined : choose(m, e.detail === 0))}
                  className={`${TRAY_ITEM} ${PRESSED} ${HOVER} ${UNAVAILABLE}`}
                >
                  <span aria-hidden="true" className={ICON}>
                    {m.icon}
                  </span>
                  <span className="max-md:sr-only">{m.label}</span>
                </button>
              </Tooltip>
            ))}
          </div>
        </Place>
      ) : null}
    </>
  );
}
