import {
  BetweenHorizontalEnd,
  BetweenVerticalEnd,
  ChevronDown,
  Eraser,
  GripHorizontal,
  GripVertical,
  MoreHorizontal,
  PanelRightOpen,
  Trash2,
  Volume2,
} from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { textForObjects, useReadAloud } from "../../audio/useReadAloud";
import {
  cellName,
  isAcross,
  shownCells,
  storedCells,
  storedSpot,
  withCell,
  withColumnAdded,
  withColumnCleared,
  withColumnRemoved,
  withRowAdded,
  withRowCleared,
  withRowRemoved,
  withTableCleared,
  type Cells,
} from "../../doc/table";
import { TABLE_MAX_COLUMNS, TABLE_MAX_ROWS, type Table } from "../../doc/types";
import { MENU_DANGER, MENU_ITEM, MENU_PANEL, MENU_SEPARATOR } from "../../ui/base/menuStyles";
import { Button } from "../../ui/base/Button";
import { Menu } from "../../ui/base/Menu";
import { Tooltip } from "../../ui/base/Tooltip";
import { BarDivider, EditorBar, UnderBar } from "../../ui/math/EditorBar";
import { rotationCenter } from "./drawing";
import { NOT_PLOTTED, SKIPPED_ROW_COLOR } from "./objects";
import { readTableRows, skippedNote } from "../../doc/tablePoints";

/**
 * Editing a table of values in place on the board (the owner's request, 30 November 2026; redesigned 8
 * December 2026 as on the Design canvas's Table-Edit): a field over each cell, in the board's HTML layer so
 * it moves and zooms with the board. A compact bar sits under the table (Row ▾ and Column ▾ menus that work at the current
 * cell, read aloud, More, Done; the owner's pick, 20 December 2026), and a grip beside the current row and above the current column opens a menu
 * for it. The first row is always the headings, so it can't be deleted.
 *
 * Keys: Tab goes along the cells (then the grips and the bar); Enter goes down a column, adding a row at the
 * bottom; the arrow keys move between cells when the caret is at the text's edge; Ctrl or ⌘ + Enter inserts a
 * row below, Ctrl or ⌘ + Shift + Backspace deletes the current row; Escape or clicking away finishes. Every
 * change goes into the board straight away, so Ctrl + Z undoes it: a run of typing in a cell is one step, each
 * insert or delete another. The details panel edits the same cells. Its key hint is shown at the top of the
 * screen (src/ui/hints.ts), not here.
 */

/** Room a bar above the table leaves for the grip there, in pixels. */
const GRIP_ROOM = 44;

type Spot = { row: number; column: number };
type Open = { kind: "row" | "column"; at: number };

export function TableEditor({
  table,
  onChange: onStoredChange,
  onFinish,
  onDetails,
  yFilled = false,
  filledBy = "graph",
}: {
  table: Table;
  /** The (stored) cells changed; `coalesce` joins a run of typing in one cell into one undo step. */
  onChange(cells: Cells, coalesce?: string): void;
  onFinish(): void;
  /** More → Details: leave the editor and go to the table's details. */
  onDetails?(): void;
  /** The y column is worked out from the linked graph's function: it shows its values and can't be typed in. */
  yFilled?: boolean;
  /** What the y column is filled from: a graph's function, or an equation wired to it. */
  filledBy?: "graph" | "equation";
}) {
  // The editor works on the cells as shown (turned round for a table with its variables across); what it
  // reports back is turned round again to the stored cells.
  const across = isAcross(table);
  const cells = shownCells(table);
  const onChange: (cells: Cells, coalesce?: string) => void = (next, coalesce) =>
    onStoredChange(storedCells(table, next), coalesce);
  /** Whether this shown cell is a heading: the first row, or for "across" the first column. */
  const isHeading = (r: number, c: number) => (across ? c === 0 : r === 0);
  /** Whether this shown cell is in the y variable (the second), which a linked graph can fill. */
  const isYCell = (r: number, c: number) => (across ? c > 0 && r === 1 : r > 0 && c === 1);
  const rows = cells.length;
  const columns = cells[0]?.length ?? 1;
  const box = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    onFinish();
  };
  const reader = useReadAloud();
  // The cell the caret is in (the bar and the grips work on it), and the menu that's open.
  const [current, setCurrent] = useState<Spot>(
    across ? { row: 0, column: columns > 1 ? 1 : 0 } : { row: rows > 1 ? 1 : 0, column: 0 },
  );
  const [open, setOpen] = useState<Open | null>(null);
  const cur: Spot = { row: Math.min(current.row, rows - 1), column: Math.min(current.column, columns - 1) };

  // Where the focus goes next, once the cells it's in are drawn (a new row's, say): once, then forgotten.
  const pendingFocus = useRef<Spot | null>(null);
  const [, redraw] = useState(0);
  const focusCell = (row: number, column: number) => {
    pendingFocus.current = { row, column };
    setCurrent({ row, column });
    redraw((n) => n + 1);
  };
  useEffect(() => {
    const to = pendingFocus.current;
    if (!to) return;
    pendingFocus.current = null;
    box.current
      ?.querySelector<HTMLInputElement>(`input[data-row="${to.row}"][data-column="${to.column}"]`)
      ?.focus({ preventScroll: true });
  });
  // Opened, the first row under the headings. A frame later: the press that opened it may still move the
  // focus to the board.
  useEffect(() => {
    const frame = requestAnimationFrame(() =>
      across ? focusCell(0, columns > 1 ? 1 : 0) : focusCell(rows > 1 ? 1 : 0, 0),
    );
    return () => cancelAnimationFrame(frame);
    // Only where it starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Focus leaving the editor (clicking away, Tab past Done) finishes it.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const out = (e: FocusEvent) => {
      if (el.contains(e.relatedTarget as Node | null)) return;
      const from = e.target;
      // Going nowhere can mean the focused cell was taken away with its row or column, which isn't
      // clicking away. That shows once the change is drawn: then the editor stays, the focus on a cell
      // that's left.
      if (!e.relatedTarget && from instanceof HTMLElement) {
        setTimeout(() => {
          if (!el.isConnected || el.contains(document.activeElement)) return;
          if (!from.isConnected || from.matches(":disabled")) {
            el.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
          } else finish();
        });
        return;
      }
      finish();
    };
    el.addEventListener("focusout", out);
    return () => el.removeEventListener("focusout", out);
    // finish reads refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** A shown cell's name for screen readers, from where it is in the stored cells. */
  const named = (r: number, col: number) => {
    const at = storedSpot(table, r, col);
    return cellName(table.cells, at.row, at.column, across);
  };
  const size = table.size;
  const skipped = readTableRows(table.cells).skipped;
  const w = size.width / columns;
  const h = size.height / rows;
  const c = rotationCenter(table);

  // The actions. Each is one undo step (one `onChange`) and puts the caret where typing carries on.
  const canAddRow = rows < TABLE_MAX_ROWS;
  const canAddColumn = columns < TABLE_MAX_COLUMNS;
  const addRow = (at: number, column = cur.column) => {
    if (!canAddRow) return;
    onChange(withRowAdded(cells, at));
    focusCell(at, column);
  };
  const addColumn = (at: number, row = cur.row) => {
    if (!canAddColumn) return;
    onChange(withColumnAdded(cells, at));
    focusCell(row, at);
  };
  /** Why a row can't be deleted, or null. The headings stay. */
  const rowDeleteReason = (at: number) =>
    !across && at === 0 ? "The first row is the headings" : rows <= 1 ? "A table needs at least one row" : null;
  const columnDeleteReason = (at: number) =>
    across && at === 0 ? "The first column is the headings" : columns <= 1 ? "A table needs at least one column" : null;
  const deleteRow = (at: number) => {
    if (rowDeleteReason(at)) return;
    onChange(withRowRemoved(cells, at));
    focusCell(Math.min(at, rows - 2), Math.min(cur.column, columns - 1));
  };
  const deleteColumn = (at: number) => {
    if (columnDeleteReason(at)) return;
    onChange(withColumnRemoved(cells, at));
    focusCell(Math.min(cur.row, rows - 1), Math.min(at, columns - 2));
  };
  const clear = (next: Cells) => {
    onChange(next);
    focusCell(cur.row, cur.column);
  };
  const rowLimit = `A table can have at most ${TABLE_MAX_ROWS} rows`;
  const columnLimit = `A table can have at most ${TABLE_MAX_COLUMNS} columns`;

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>, row: number, column: number) => {
    const mod = e.ctrlKey || e.metaKey;
    const input = e.currentTarget;
    const go = (r: number, col: number) => {
      e.preventDefault();
      focusCell(r, col);
    };
    if (e.key === "Escape") {
      e.preventDefault();
      finish();
    } else if (e.key === "Enter" && mod) {
      // A value after this one, the caret in it: a row below, or for variables across a column to the right.
      e.preventDefault();
      if (across) addColumn(column + 1, row);
      else addRow(row + 1, column);
    } else if (e.key === "Enter") {
      // Along the variable's values, as in a spreadsheet (down, or across for a table across); past the end,
      // a new value.
      e.preventDefault();
      if (across) {
        if (column + 1 >= columns) {
          if (!canAddColumn) return;
          onChange(withColumnAdded(cells, columns));
        }
        focusCell(row, column + 1);
      } else {
        if (row + 1 >= rows) {
          if (!canAddRow) return;
          onChange(withRowAdded(cells, cells.length));
        }
        focusCell(row + 1, column);
      }
    } else if (e.key === "Backspace" && mod && e.shiftKey) {
      e.preventDefault();
      if (across) deleteColumn(column);
      else deleteRow(row);
    } else if (!mod && !e.altKey && !e.shiftKey) {
      // Arrow keys carry on to the next cell once the caret is at the text's edge.
      const atStart = input.selectionStart === 0 && input.selectionEnd === 0;
      const atEnd = input.selectionStart === input.value.length && input.selectionEnd === input.value.length;
      if (e.key === "ArrowDown" && row + 1 < rows) go(row + 1, column);
      else if (e.key === "ArrowUp" && row > 0) go(row - 1, column);
      else if (e.key === "ArrowRight" && atEnd && column + 1 < columns) go(row, column + 1);
      else if (e.key === "ArrowLeft" && atStart && column > 0) go(row, column - 1);
    }
  };

  // A press on the grips and the bar must not take the focus from the cell.
  const keepFocus = (e: MouseEvent) => e.preventDefault();
  const columnGripName = across && cur.column === 0 ? "Headings column options" : `Column ${cur.column + 1} options`;
  const rowGripName =
    !across && cur.row === 0 ? "Headings row options" : `Row ${across ? cur.row + 1 : cur.row} options`;
  const rowMenuAt = open?.kind === "row" ? open.at : null;
  const columnMenuAt = open?.kind === "column" ? open.at : null;
  const closeMenu = (back: boolean) => {
    setOpen(null);
    if (back) focusCell(cur.row, cur.column);
  };

  return (
    // The keys and presses here are the editor's own: the group only names what the fields are part of.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      ref={box}
      className="mc-table-editor"
      role="group"
      aria-label="Editing the table. Tab goes along the cells, Enter to the next value, Ctrl + Enter adds one; Escape finishes."
      data-editing-id={table.id}
      onKeyDown={(e) => {
        // Escape on a grip or a bar button finishes too (a menu takes its own Escape first).
        if (e.key === "Escape" && !(e.target instanceof HTMLInputElement)) {
          e.preventDefault();
          finish();
        }
      }}
      style={{
        left: table.position.x,
        top: table.position.y,
        width: size.width,
        ...(table.rotation ? { transform: `rotate(${table.rotation}deg)`, transformOrigin: `${c.x}px ${c.y}px` } : {}),
      }}
    >
      <div
        className="mc-table-editor-cells"
        style={{ gridTemplateColumns: `repeat(${columns}, ${w}px)`, gridAutoRows: `${h}px` }}
      >
        {cells.map((row, r) =>
          row.map((value, col) => (
            <input
              key={`${r},${col}`}
              data-row={r}
              data-column={col}
              data-heading={isHeading(r, col) ? "" : undefined}
              data-band={r === cur.row || col === cur.column ? "" : undefined}
              aria-label={yFilled && isYCell(r, col) ? `${named(r, col)}, from the ${filledBy}` : named(r, col)}
              readOnly={yFilled && isYCell(r, col)}
              value={value}
              spellCheck={false}
              style={{ fontSize: table.fontSize }}
              onFocus={() => setCurrent({ row: r, column: col })}
              onChange={(e) => onChange(withCell(cells, r, col, e.target.value), `table-cell:${table.id}:${r},${col}`)}
              onKeyDown={(e) => onKeyDown(e, r, col)}
            />
          )),
        )}
      </div>

      {table.graphLink !== undefined && skipped.length ? (
        <div role="status" className="sr-only">
          {skippedNote(skipped, across)}
        </div>
      ) : null}
      {yFilled ? (
        <div
          data-testid="table-y-filled"
          className="pointer-events-none absolute flex items-center whitespace-nowrap"
          style={
            across
              ? { left: 0, top: size.height + 4, height: h, fontSize: 16, color: "var(--mc-muted)" }
              : { left: size.width + 10, top: 0, height: h, fontSize: 16, color: "var(--mc-muted)" }
          }
        >
          y comes from the {filledBy}
        </div>
      ) : null}
      {/* Rows a table linked to a graph doesn't plot: the warning icon alone, named and explained by its tooltip. */}
      {table.graphLink !== undefined
        ? skipped.map((row) => (
            <div
              key={`skipped-${row}`}
              className="absolute flex items-center whitespace-nowrap"
              style={
                across
                  ? { left: row * w, top: size.height + 4, width: w, justifyContent: "center", height: h }
                  : { left: size.width + 10, top: row * h, height: h }
              }
            >
              <Tooltip label={NOT_PLOTTED} placement="top">
                <span
                  data-testid="table-skipped-row"
                  role="img"
                  aria-label={NOT_PLOTTED}
                  style={{ fontSize: 20, color: SKIPPED_ROW_COLOR }}
                >
                  ⚠
                </span>
              </Tooltip>
            </div>
          ))
        : null}

      {/* The grips: above the current column and beside the current row. Their menus are the same actions. */}
      <div className="mc-table-grip mc-table-grip-column" style={{ left: cur.column * w, width: w }}>
        <Tooltip label={columnGripName} placement="top">
          <button
            type="button"
            className="mc-table-grip-button"
            aria-label={columnGripName}
            aria-haspopup="menu"
            aria-expanded={columnMenuAt !== null}
            onMouseDown={keepFocus}
            onClick={() => setOpen(columnMenuAt !== null ? null : { kind: "column", at: cur.column })}
          >
            <GripHorizontal size={16} aria-hidden="true" />
          </button>
        </Tooltip>
        {columnMenuAt !== null ? (
          <EditorMenu
            label={across && columnMenuAt === 0 ? "Headings column" : `Column ${columnMenuAt + 1}`}
            from="below"
            onClose={closeMenu}
            items={[
              // Nothing goes left of the headings column of a table with its variables across.
              ...(across && columnMenuAt === 0
                ? []
                : [
                    {
                      label: "Insert column left",
                      icon: <BetweenVerticalEnd size={18} className="-scale-x-100" />,
                      disabled: !canAddColumn,
                      reason: columnLimit,
                      onSelect: () => addColumn(columnMenuAt),
                    },
                  ]),
              {
                label: "Insert column right",
                icon: <BetweenVerticalEnd size={18} />,
                disabled: !canAddColumn,
                reason: columnLimit,
                onSelect: () => addColumn(columnMenuAt + 1),
              },
              {
                label: "Clear column",
                icon: <Eraser size={18} />,
                onSelect: () => clear(withColumnCleared(cells, columnMenuAt)),
              },
              {
                label: "Delete column",
                icon: <Trash2 size={18} />,
                danger: true,
                dividerBefore: true,
                disabled: Boolean(columnDeleteReason(columnMenuAt)),
                reason: columnDeleteReason(columnMenuAt) ?? undefined,
                onSelect: () => deleteColumn(columnMenuAt),
              },
            ]}
          />
        ) : null}
      </div>
      <div className="mc-table-grip mc-table-grip-row" style={{ top: cur.row * h, height: h }}>
        <Tooltip label={rowGripName} placement="top">
          <button
            type="button"
            className="mc-table-grip-button"
            aria-label={rowGripName}
            aria-haspopup="menu"
            aria-expanded={rowMenuAt !== null}
            onMouseDown={keepFocus}
            onClick={() => setOpen(rowMenuAt !== null ? null : { kind: "row", at: cur.row })}
          >
            <GripVertical size={16} aria-hidden="true" />
          </button>
        </Tooltip>
        {rowMenuAt !== null ? (
          <EditorMenu
            label={!across && rowMenuAt === 0 ? "Headings row" : `Row ${across ? rowMenuAt + 1 : rowMenuAt}`}
            from="beside"
            onClose={closeMenu}
            items={[
              // Nothing goes above the headings.
              ...(across || rowMenuAt > 0
                ? [
                    {
                      label: "Insert row above",
                      icon: <BetweenHorizontalEnd size={18} className="-scale-y-100" />,
                      disabled: !canAddRow,
                      reason: rowLimit,
                      onSelect: () => addRow(rowMenuAt),
                    },
                  ]
                : []),
              {
                label: "Insert row below",
                icon: <BetweenHorizontalEnd size={18} />,
                disabled: !canAddRow,
                reason: rowLimit,
                onSelect: () => addRow(rowMenuAt + 1),
              },
              {
                label: "Clear row",
                icon: <Eraser size={18} />,
                onSelect: () => clear(withRowCleared(cells, rowMenuAt)),
              },
              ...(across || rowMenuAt > 0
                ? [
                    {
                      label: "Delete row",
                      icon: <Trash2 size={18} />,
                      danger: true,
                      dividerBefore: true,
                      disabled: Boolean(rowDeleteReason(rowMenuAt)),
                      reason: rowDeleteReason(rowMenuAt) ?? undefined,
                      onSelect: () => deleteRow(rowMenuAt),
                    },
                  ]
                : []),
            ]}
          />
        ) : null}
      </div>

      {/* Under the table, at one size at any zoom, and always on screen. Still here in the page: Tab comes to it after
          the grips. */}
      <UnderBar
        layer="top"
        // Above a table with no room under it, it clears the grip of the current column.
        headroom={GRIP_ROOM}
        under={() => box.current?.querySelector(".mc-table-editor-cells")?.getBoundingClientRect() ?? null}
      >
        <EditorBar role="group" label="Table actions" onDone={finish}>
          <Menu
            variant="quiet"
            className="gap-1 max-[30rem]:px-2"
            items={[
              ...(across || cur.row > 0
                ? [
                    {
                      label: "Add a row above",
                      icon: <BetweenHorizontalEnd size={18} className="-scale-y-100" />,
                      disabled: !canAddRow,
                      onSelect: () => addRow(cur.row),
                    },
                  ]
                : []),
              {
                label: "Add a row below",
                icon: <BetweenHorizontalEnd size={18} />,
                disabled: !canAddRow,
                shortcut: { label: "Ctrl + Enter", keys: "Control+Enter" },
                onSelect: () => addRow(cur.row + 1),
              },
              {
                label: "Clear this row",
                icon: <Eraser size={18} />,
                groupStart: true,
                onSelect: () => clear(withRowCleared(cells, cur.row)),
              },
              {
                label: "Delete this row",
                icon: <Trash2 size={18} />,
                groupStart: true,
                disabled: Boolean(rowDeleteReason(cur.row)),
                shortcut: { label: "Ctrl + Shift + Backspace", keys: "Control+Shift+Backspace" },
                onSelect: () => deleteRow(cur.row),
              },
            ]}
          >
            Row
            <ChevronDown size={18} aria-hidden="true" />
          </Menu>
          <Menu
            variant="quiet"
            className="gap-1 max-[30rem]:px-2"
            items={[
              ...(!across || cur.column > 0
                ? [
                    {
                      label: "Add a column to the left",
                      icon: <BetweenVerticalEnd size={18} className="-scale-x-100" />,
                      disabled: !canAddColumn,
                      onSelect: () => addColumn(cur.column),
                    },
                  ]
                : []),
              {
                label: "Add a column to the right",
                icon: <BetweenVerticalEnd size={18} />,
                disabled: !canAddColumn,
                onSelect: () => addColumn(cur.column + 1),
              },
              {
                label: "Clear this column",
                icon: <Eraser size={18} />,
                groupStart: true,
                onSelect: () => clear(withColumnCleared(cells, cur.column)),
              },
              {
                label: "Delete this column",
                icon: <Trash2 size={18} />,
                groupStart: true,
                disabled: Boolean(columnDeleteReason(cur.column)),
                onSelect: () => deleteColumn(cur.column),
              },
            ]}
          >
            Column
            <ChevronDown size={18} aria-hidden="true" />
          </Menu>
          <BarDivider className="max-[30rem]:hidden" />
          {reader.supported ? (
            <Button
              variant="quiet"
              iconOnly
              icon={<Volume2 size={20} />}
              aria-label="Read aloud"
              onClick={() => reader.read(textForObjects([table]))}
            />
          ) : null}
          <Menu
            variant="quiet"
            iconOnly
            icon={<MoreHorizontal size={20} />}
            aria-label="More"
            align="end"
            items={[
              {
                label: "Clear table",
                icon: <Eraser size={18} />,
                onSelect: () => clear(withTableCleared(cells)),
              },
              ...(onDetails
                ? [
                    {
                      label: "Details",
                      icon: <PanelRightOpen size={18} />,
                      groupStart: true,
                      onSelect: () => (finish(), onDetails()),
                    },
                  ]
                : []),
            ]}
          />
        </EditorBar>
      </UnderBar>
    </div>
  );
}

interface EditorMenuItem {
  label: string;
  icon: ReactNode;
  onSelect(): void;
  disabled?: boolean;
  /** Why it's unavailable. */
  reason?: string;
  danger?: boolean;
  dividerBefore?: boolean;
}

/**
 * A grip's menu: the look of every other menu, in the browser's top layer under the grip (or beside a row's), so no bar
 * covers it, the board's zoom doesn't change its size and it is always on screen. Arrow keys, Home and End move, Enter
 * or Space chooses, Escape closes and the caret goes back to its cell; a press elsewhere, or moving the board, closes it.
 */
function EditorMenu({
  label,
  items,
  from,
  onClose,
}: {
  label: string;
  items: readonly EditorMenuItem[];
  /** Where it opens from its grip. */
  from: "below" | "beside";
  onClose(back: boolean): void;
}) {
  const menu: RefObject<HTMLDivElement | null> = useRef(null);
  const buttons = () => [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
  const enabled = () => buttons().filter((b) => b.getAttribute("aria-disabled") !== "true");
  useLayoutEffect(() => {
    const el = menu.current;
    const grip = el?.parentElement?.querySelector(".mc-table-grip-button")?.getBoundingClientRect();
    if (!el || !grip) return;
    if (typeof el.showPopover === "function") {
      try {
        el.popover = "manual";
        el.showPopover();
      } catch {
        // A browser without the Popover API: it stays a plain fixed layer.
      }
    }
    const EDGE = 8;
    const { offsetWidth: width, offsetHeight: height } = el;
    const x = from === "below" ? grip.left : grip.right + 4;
    const y = from === "below" ? grip.bottom + 4 : grip.top;
    el.style.left = `${Math.max(EDGE, Math.min(x, window.innerWidth - EDGE - width))}px`;
    el.style.top = `${Math.max(EDGE, Math.min(y, window.innerHeight - EDGE - height))}px`;
  }, [from]);
  useEffect(() => {
    enabled()[0]?.focus({ preventScroll: true });
    const away = (e: Event) => {
      if (!menu.current?.contains(e.target as Node) && !(e.target as Element).closest?.(".mc-table-grip-button")) {
        onClose(false);
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("wheel", away, { capture: true, passive: true });
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("wheel", away, { capture: true });
    };
    // Opened once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const move = (e: KeyboardEvent) => {
    const list = enabled();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    let to: HTMLButtonElement | undefined;
    if (e.key === "ArrowDown") to = list[(at + 1) % list.length];
    else if (e.key === "ArrowUp") to = list[(at - 1 + list.length) % list.length];
    else if (e.key === "Home") to = list[0];
    else if (e.key === "End") to = list[list.length - 1];
    else if (e.key === "Escape" || e.key === "Tab") {
      e.preventDefault();
      e.stopPropagation();
      onClose(true);
      return;
    } else return;
    e.preventDefault();
    e.stopPropagation();
    to?.focus({ preventScroll: true });
  };
  return (
    <div
      ref={menu}
      role="menu"
      tabIndex={-1}
      aria-label={label}
      data-anim="pop"
      onKeyDown={move}
      onMouseDown={(e) => e.preventDefault()}
      className={`fixed inset-auto z-(--mc-z-drawer) m-0 ${MENU_PANEL}`}
    >
      {items.map((item) => (
        <div key={item.label} className="contents">
          {item.dividerBefore ? <div role="separator" className={MENU_SEPARATOR} /> : null}
          <Tooltip label={item.disabled ? item.reason : undefined}>
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              aria-disabled={item.disabled || undefined}
              onClick={() => {
                if (item.disabled) return;
                onClose(false);
                item.onSelect();
              }}
              className={`${MENU_ITEM} ${item.danger ? MENU_DANGER : ""}`}
            >
              {item.icon}
              {item.label}
            </button>
          </Tooltip>
        </div>
      ))}
    </div>
  );
}
