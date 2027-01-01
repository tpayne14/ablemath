import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button, Tooltip } from "./base";
import { OPENED } from "./base/styles";
import { LogoMark } from "./brand/Logo";
import { MENU_ITEM, MENU_KEY, MENU_PANEL, MENU_SEPARATOR } from "./base/menuStyles";
import { Fragment } from "react";

export interface MenuItem {
  label: string;
  icon: ReactNode;
  onSelect(): void;
  disabled?: boolean;
  /** Opens a dialog (announced as such). */
  dialog?: boolean;
  /** Starts a new group, after a hairline. */
  groupStart?: boolean;
  /** Its key, shown at the end ("?"). */
  shortcut?: string;
}

/**
 * The main menu, behind the logo at the top left: what is done to the board as a whole (open, save, print), then help.
 * Settings are not here: the gear is their one place. A disclosure (a button that
 * shows a list of buttons), not an ARIA menu, so it works the same with Tab,
 * screen readers and switches. Escape, a click outside or tabbing away closes it.
 */
export function MainMenu({ items, footer }: { items: readonly MenuItem[]; footer?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    wrapper.current?.querySelector<HTMLElement>(`#${CSS.escape(panelId)} button:not([disabled])`)?.focus();
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      button.current?.focus();
    };
    // Tabbing out of the menu closes it.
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
  }, [open, panelId]);

  const choose = (item: MenuItem) => {
    setOpen(false);
    // Focus the menu button first, so a dialog the item opens returns focus there.
    button.current?.focus();
    item.onSelect();
  };

  return (
    <div ref={wrapper} className="pointer-events-auto relative">
      <Tooltip label="Menu" placement="bottom">
        <Button
          ref={button}
          variant="quiet"
          aria-label="Menu"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
          className={`gap-0.5! px-1.5! ${OPENED}`}
        >
          <LogoMark size="1.625rem" />
          <ChevronDown size={14} aria-hidden="true" className="text-muted" />
        </Button>
      </Tooltip>
      {/* Always on the page, so that the save status in it can be read at any time; motion.ts animates `hidden` too. */}
      <div
        id={panelId}
        data-testid="main-menu"
        data-anim="pop"
        hidden={!open}
        // Hangs below the button, so it may only be as tall as what is left of the screen (it scrolls).
        style={{ maxHeight: "calc(100dvh - 5.5rem)" }}
        className={`absolute top-full left-0 z-40 mt-3 max-w-[calc(100vw-2rem)] min-w-70 ${MENU_PANEL}`}
      >
        {items.map((item) => (
          <Fragment key={item.label}>
            {item.groupStart ? <div role="separator" className={MENU_SEPARATOR} /> : null}
            <button
              type="button"
              onClick={() => choose(item)}
              disabled={item.disabled}
              aria-disabled={item.disabled || undefined}
              aria-haspopup={item.dialog ? "dialog" : undefined}
              aria-keyshortcuts={item.shortcut}
              className={`${MENU_ITEM} disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <span aria-hidden="true" className="flex">
                {item.icon}
              </span>
              {item.label}
              {item.shortcut ? (
                <span aria-hidden="true" className={MENU_KEY}>
                  {item.shortcut}
                </span>
              ) : null}
            </button>
          </Fragment>
        ))}
        {footer ? (
          <>
            <div role="separator" className={MENU_SEPARATOR} />
            <div className="flex items-center gap-2 px-2.5 pt-1 pb-1.5 text-(length:--mc-text-sm) leading-snug text-muted">
              {footer}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
