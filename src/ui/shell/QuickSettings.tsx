import { Settings, SlidersHorizontal } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ToolButton } from "../base";
import { MENU_ITEM } from "../base/menuStyles";
import { OPENED } from "../base/styles";
import { ProfileSelect } from "./ProfileSelect";
import { ButtonSizeRow, ModeRow, TextSizeRow, ThemeRow, ViewRow, WorkspaceRow } from "./settingRows";

export interface QuickSettingsProps {
  /** Opens the full Settings. */
  onAllSettings(): void;
}

const Divider = () => <hr className="m-0 w-full border-0 border-t border-solid border-line" />;

/**
 * Settings, the gear at the top right: what a person changes while working, in two groups (how the board looks, and
 * which tools it shows), and the way to all the rest. It is the only door to Settings on the board (the owner's brief,
 * 1 January 2027: one place for each thing). A disclosure (a button that shows a panel), since a `role="menu"` can't
 * hold a switch or a choice (the base Menu says so). Escape, a press outside or tabbing away closes it.
 */
export function QuickSettings({ onAllSettings }: QuickSettingsProps) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      button.current?.focus();
    };
    const onFocusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Node | null;
      if (next && !wrapper.current?.contains(next)) setOpen(false);
    };
    const el = wrapper.current;
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    el?.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
      el?.removeEventListener("focusout", onFocusOut);
    };
  }, [open]);

  // The panel hangs from its button's right edge, which on a phone (where the button is at the left) sent it off
  // the screen, and bigger buttons or text widen it (the owner's report from an iPhone: with Largest the panel
  // went off screen and couldn't be reached to set it back). Whenever it changes it's moved back inside.
  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el) return;
    const place = () => {
      el.style.translate = "";
      // However tall the top bar has grown, the panel gets the room below it and scrolls inside that.
      el.style.maxHeight = "";
      const top = el.getBoundingClientRect().top;
      el.style.maxHeight = `${Math.max(160, window.innerHeight - top - 8)}px`;
      const box = el.getBoundingClientRect();
      const margin = 8;
      let dx = 0;
      if (box.right > window.innerWidth - margin) dx = window.innerWidth - margin - box.right;
      if (box.left + dx < margin) dx = margin - box.left;
      if (dx) el.style.translate = `${dx}px 0`;
    };
    place();
    // Bigger text or buttons change the layout after this render, so it's placed again when anything moves.
    const watcher = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    watcher?.observe(el);
    watcher?.observe(document.documentElement);
    if (wrapper.current) watcher?.observe(wrapper.current);
    window.addEventListener("resize", place);
    return () => {
      watcher?.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [open]);

  return (
    <div ref={wrapper} className="relative">
      <ToolButton
        ref={button}
        nameBySize
        tooltipPlacement="bottom"
        label="Settings"
        icon={<Settings size={20} />}
        pressed={null}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-haspopup="true"
        onSelect={() => setOpen((o) => !o)}
        className={`shrink-0 ${OPENED}`}
      />
      {open ? (
        <div
          id={panelId}
          ref={panel}
          role="group"
          aria-label="Settings"
          data-aa-panel=""
          data-anim="pop"
          className="absolute end-0 top-full z-40 mt-2 flex w-[min(27rem,calc(100vw-1rem))] flex-col overflow-y-auto gap-3 p-[min(1rem,4vw)] *:shrink-0 mc-popup rounded-(--mc-radius-lg) border border-solid border-line bg-raised shadow-(--mc-shadow)"
        >
          <ProfileSelect className="flex-wrap justify-between" />
          <Divider />
          <ThemeRow />
          <TextSizeRow />
          <ButtonSizeRow />
          <Divider />
          <WorkspaceRow />
          <ViewRow />
          <ModeRow />
          <Divider />
          <button
            type="button"
            aria-haspopup="dialog"
            className={`-mx-2.5 -my-2 w-auto! ${MENU_ITEM}`}
            onClick={() => {
              setOpen(false);
              // The gear first, so that closing the full Settings comes back to it.
              button.current?.focus();
              onAllSettings();
            }}
          >
            <SlidersHorizontal size={18} aria-hidden="true" />
            All settings
          </button>
        </div>
      ) : null}
    </div>
  );
}
