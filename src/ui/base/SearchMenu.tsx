import { Search } from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { twoColumns } from "./twoColumns";
import { ICON, FOCUS_RING, KEY, POPUP, SEARCH, SEARCH_INPUT } from "./styles";
import { MENU_ITEM, MENU_TITLE } from "./menuStyles";

export interface SearchMenuOption {
  /** Unique within the menu. */
  id: string;
  /** The words on the row, and its name. */
  label: string;
  /** An icon beside the words. Hidden from screen readers. */
  icon?: ReactNode;
}

export interface SearchMenuGroup<T extends SearchMenuOption = SearchMenuOption> {
  label: string;
  options: readonly T[];
}

export interface SearchMenuProps<T extends SearchMenuOption = SearchMenuOption> {
  open: boolean;
  /** The button that opens it. The menu sits above it (below only when there is no room above) and returns focus to it. */
  anchor: RefObject<HTMLElement | null>;
  /** The menu's name ("Add"), spoken when it opens. */
  label: string;
  /** What the search box says when it is empty ("Search what to add"). */
  placeholder: string;
  /** Every option, in labeled groups: what shows while nothing is typed. */
  groups: readonly SearchMenuGroup<T>[];
  /** The options that fit what was typed, best first: shown as one list. */
  search(query: string): readonly T[];
  /** Chosen (click, tap, Enter). The menu has already closed, and focus is back on the anchor unless `onChoose` moves it. */
  onChoose(option: T): void;
  /** Escape, a press outside, or focus leaving. `returnFocus`: it was the keyboard, so focus goes back to the anchor. */
  onClose(returnFocus: boolean): void;
  /** Said and shown when nothing fits. */
  empty?: string;
  /**
   * Whether the search box takes the focus when it opens (default). Switch scanning turns this off: a focused text box
   * puts scanning into its typing panel, and the options are what it should scan. The box is still a Tab or a press away.
   */
  focusSearch?: boolean;
  /** The key that opens the menu ("Shift + A"), shown beside the search box. */
  shortcut?: string | undefined;
  /**
   * The groups stand in two columns as even as they can be, so that a long list is seen whole (for a screen wide enough).
   * Left and Right then go across, while nothing is typed.
   */
  wide?: boolean;
  /** The id of the menu's box, which the anchor's `aria-controls` names while it is open. */
  id: string;
}

/**
 * A menu with a search box at the top (docs/design-system.md, section 9, "Searchable menu"): the options in labeled
 * groups, narrowed to a ranked list as words are typed. It follows the WAI-ARIA combobox pattern with a listbox:
 * focus stays in the search box, ArrowDown and ArrowUp move the highlighted row (named by `aria-activedescendant`),
 * Enter chooses it, Escape closes and returns focus to the anchor. Every row is a button-sized target, so a press,
 * a switch or dwell works too, and the groups are `role="group"`s, which switch scanning steps through one at a time.
 *
 * The anchor owns whether it is open, so it can be opened from a key, a command or a press.
 */
export function SearchMenu<T extends SearchMenuOption>(props: SearchMenuProps<T>) {
  const {
    open,
    anchor,
    label,
    placeholder,
    groups,
    search,
    onChoose,
    onClose,
    empty = "Nothing fits that.",
    id,
    focusSearch = true,
    shortcut,
    wide = false,
  } = props;
  if (!open) return null;
  return (
    <Popup
      anchor={anchor}
      label={label}
      placeholder={placeholder}
      groups={groups}
      search={search}
      onChoose={onChoose}
      onClose={onClose}
      empty={empty}
      id={id}
      focusSearch={focusSearch}
      shortcut={shortcut}
      wide={wide}
    />
  );
}

function Popup<T extends SearchMenuOption>({
  anchor,
  label,
  placeholder,
  groups,
  search,
  onChoose,
  onClose,
  empty,
  id,
  focusSearch,
  shortcut,
  wide,
}: Omit<SearchMenuProps<T>, "open" | "focusSearch"> & { empty: string; focusSearch: boolean }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [placement, setPlacement] = useState<{ left: number; top?: number; bottom?: number; maxHeight: number } | null>(
    null,
  );
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const typed = query.trim() !== "";
  const found = typed ? search(query) : [];
  const columns = typed ? [[{ label: "Matches", options: found }]] : wide ? twoColumns(groups) : [groups];
  const shown: readonly SearchMenuGroup<T>[] = columns.flat();
  const flat = shown.flatMap((g) => g.options);
  const current = Math.min(active, Math.max(0, flat.length - 1));
  const optionId = (n: number) => `${listId}-${n}`;

  // In the browser's top layer, so it is above every bar.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || typeof el.showPopover !== "function") return;
    try {
      el.popover = "manual";
      el.showPopover();
    } catch {
      // A browser without the Popover API: it stays a plain fixed layer.
    }
  }, []);

  // Above the anchor, centered on it, kept on screen. It keeps the room it had when it opened as its height, so the
  // box doesn't jump as the list gets shorter while typing.
  useLayoutEffect(() => {
    const el = box.current;
    const from = anchor.current?.getBoundingClientRect();
    if (!el || !from) return;
    const edge = 8;
    const gap = 10;
    const width = el.getBoundingClientRect().width;
    const left = Math.max(edge, Math.min(from.left + from.width / 2 - width / 2, window.innerWidth - edge - width));
    const roomAbove = from.top - gap - edge;
    const roomBelow = window.innerHeight - from.bottom - gap - edge;
    const wanted = Math.min(el.scrollHeight, 34 * 16);
    const above = roomAbove >= Math.min(wanted, 320) || roomAbove >= roomBelow;
    const maxHeight = Math.max(160, Math.min(above ? roomAbove : roomBelow, window.innerHeight - 2 * edge));
    // Above, it hangs from the anchor's edge, so a shorter list (while typing) stays against the button.
    setPlacement(
      above
        ? { left, bottom: window.innerHeight - (from.top - gap), maxHeight }
        : { left, top: from.bottom + gap, maxHeight },
    );
  }, [anchor]);

  useEffect(() => {
    if (!placement) return;
    (focusSearch ? input.current : box.current)?.focus({ preventScroll: true });
  }, [placement, focusSearch]);

  // A press outside, or focus leaving both the menu and its button, closes it without taking focus back.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (box.current?.contains(target) || anchor.current?.contains(target)) return;
      onClose(false);
    };
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget as Node | null;
      if (!next || box.current?.contains(next) || anchor.current?.contains(next)) return;
      onClose(false);
    };
    const el = box.current;
    document.addEventListener("pointerdown", onPointerDown, true);
    el?.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      el?.removeEventListener("focusout", onFocusOut);
    };
  }, [anchor, onClose]);

  // The highlighted row stays in view.
  useEffect(() => {
    document.getElementById(optionId(current))?.scrollIntoView?.({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- optionId only depends on listId
  }, [current, query]);

  const choose = (option: T) => {
    onClose(true);
    onChoose(option);
  };

  /** The row level with the highlighted one in the other column, or -1. */
  const across = (to: -1 | 1): number => {
    const here = document.getElementById(optionId(current))?.getBoundingClientRect();
    if (!here) return -1;
    let best = -1;
    let least = Infinity;
    flat.forEach((_, n) => {
      const there = document.getElementById(optionId(n))?.getBoundingClientRect();
      if (!there || (there.left - here.left) * to < here.width / 2) return;
      const off = Math.abs(there.top - here.top);
      if (off < least) [best, least] = [n, off];
    });
    return best;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (wide && !typed && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
      const to = across(event.key === "ArrowLeft" ? -1 : 1);
      if (to >= 0) {
        event.preventDefault();
        setActive(to);
      }
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!flat.length) return;
      setActive((current + (event.key === "ArrowDown" ? 1 : flat.length - 1)) % flat.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      const option = flat[current];
      if (option) choose(option);
    } else if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      event.stopPropagation();
      onClose(true);
    }
  };

  let row = -1;
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape from a row's button-less list
    <div
      ref={box}
      id={id}
      data-anim="pop"
      role="group"
      aria-label={label}
      tabIndex={-1}
      data-search-menu=""
      onKeyDown={(event) => {
        // Escape from anywhere but the search box (which handles its own): close and give focus back.
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose(true);
        }
      }}
      style={
        placement
          ? { left: placement.left, top: placement.top, bottom: placement.bottom, maxHeight: placement.maxHeight }
          : { left: 0, top: 0, visibility: "hidden" }
      }
      className={`fixed inset-auto z-(--mc-z-drawer) m-0 flex ${wide ? "w-[min(34rem,calc(100vw-1rem))]" : "w-[min(22rem,calc(100vw-1rem))]"} flex-col gap-(--mc-inset) p-(--mc-inset) ${POPUP} ${FOCUS_RING}`}
    >
      <label className={SEARCH}>
        <Search size={18} aria-hidden="true" className="shrink-0 text-muted" />
        <input
          ref={input}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={flat[current] ? optionId(current) : undefined}
          aria-autocomplete="list"
          aria-label={placeholder}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          className={SEARCH_INPUT}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        {shortcut ? (
          <kbd aria-hidden="true" className={`text-muted max-md:hidden ${KEY}`}>
            {shortcut}
          </kbd>
        ) : null}
      </label>
      <div
        id={listId}
        role="listbox"
        aria-label={`${label} choices`}
        tabIndex={-1}
        // The search box keeps the focus: pressing a row must not take it.
        onMouseDown={(e) => e.preventDefault()}
        className={`grid min-h-0 items-start gap-x-2 overflow-y-auto overscroll-contain rounded-(--mc-radius) ${
          columns.length > 1 ? "grid-cols-2" : ""
        }`}
      >
        {flat.length === 0 ? (
          <p className="m-0 px-2.5 py-3 text-muted">{empty}</p>
        ) : (
          columns.map((column, c) => (
            <div key={c} role="presentation" className="flex min-w-0 flex-col gap-(--mc-size-gap)">
              {column.map((group) => (
                <div
                  key={group.label}
                  role="group"
                  aria-label={group.label}
                  className="flex flex-col gap-(--mc-size-gap)"
                >
                  {typed ? null : (
                    <div role="presentation" className={`${MENU_TITLE} font-bold`}>
                      {group.label}
                    </div>
                  )}
                  {group.options.map((option) => {
                    const n = ++row;
                    return (
                      <button
                        key={option.id}
                        id={optionId(n)}
                        type="button"
                        role="option"
                        tabIndex={-1}
                        aria-selected={n === current}
                        onClick={() => choose(option)}
                        className={`${MENU_ITEM} aria-selected:bg-selected! aria-selected:font-medium aria-selected:shadow-[inset_0_0_0_1.5px_var(--mc-accent)] aria-selected:[&_svg]:text-accent!`}
                      >
                        {option.icon ? (
                          <span aria-hidden="true" className={ICON}>
                            {option.icon}
                          </span>
                        ) : null}
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          ))
        )}
      </div>
      <p role="status" className="sr-only">
        {typed
          ? flat.length
            ? `${flat.length} ${flat.length === 1 ? "choice fits" : "choices fit"}`
            : "No choices fit"
          : ""}
      </p>
    </div>
  );
}
