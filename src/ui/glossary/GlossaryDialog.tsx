import { Plus, Search, Volume2, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useReadAloud } from "../../audio/useReadAloud";
import { GLOSSARY, glossaryEntry } from "../../math/glossary";
import { Button, Dialog } from "../base";
import { CHOICE, SEARCH, SEARCH_INPUT } from "../base/styles";
import { VoiceNotice } from "../ReadingStrip";
import { EquationView } from "../math/EquationView";
import { GlossaryPicture } from "./GlossaryPicture";
import { useGlossary } from "./glossaryState";

/**
 * The glossary (roadmap 2.20, K3): the words on the left, found by typing, and the one picked on the right with
 * its meaning, an example, a picture, a way to hear it, and a way to put it on the board as a card (`onAdd`, left out
 * where nothing can be added). A real dialog: focus stays inside, Escape closes.
 */
export function GlossaryDialog({ onAdd }: { onAdd?: ((word: string) => void) | undefined } = {}) {
  const { open, word, asked, closeGlossary } = useGlossary();
  const read = useReadAloud();
  const start = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState("");
  // A fresh look each time it is asked for (set while rendering, as React advises, not in an effect).
  const [seen, setSeen] = useState(0);
  if (open && asked !== seen) {
    setSeen(asked);
    setQuery("");
    setPicked(glossaryEntry(word)?.word ?? GLOSSARY[0]?.word ?? "");
  }

  const q = query.trim().toLowerCase();
  const matches = (text: string) =>
    GLOSSARY.filter(
      (e) =>
        !text ||
        e.word.includes(text) ||
        e.also.some((a) => a.includes(text)) ||
        e.definition.toLowerCase().includes(text),
    );
  const list = matches(q);
  // The chosen word is always one of the listed ones: the first, if the chosen one was narrowed away.
  const entry = list.find((e) => e.word === picked) ?? list[0];
  const chosen = entry?.word ?? "";

  // Keep the chosen word in view in the list (when opened on a word far down, or moved to with the keys).
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [open, chosen]);

  /** Moves to a word: chosen, shown on the right, and focused (arrow keys, Home, End, a typed letter). */
  const go = (word: string | undefined) => {
    if (!word) return;
    setPicked(word);
    listRef.current?.querySelector<HTMLElement>(`[data-glossary-entry="${word}"]`)?.focus();
  };
  const onListKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const at = list.findIndex((w) => w.word === chosen);
    let next: string | undefined;
    if (e.key === "ArrowDown") next = list[Math.min(list.length - 1, at + 1)]?.word;
    else if (e.key === "ArrowUp") next = list[Math.max(0, at - 1)]?.word;
    else if (e.key === "Home") next = list[0]?.word;
    else if (e.key === "End") next = list[list.length - 1]?.word;
    else if (e.key.length === 1 && /\p{L}/u.test(e.key)) {
      const c = e.key.toLowerCase();
      const after = [...list.slice(at + 1), ...list.slice(0, at + 1)];
      next = after.find((w) => w.word.startsWith(c))?.word;
      e.stopPropagation();
      e.preventDefault();
      go(next);
      return;
    } else return;
    e.preventDefault();
    e.stopPropagation();
    go(next);
  };
  return (
    <Dialog
      open={open}
      onClose={closeGlossary}
      title="Glossary"
      description="Words used in algebra. Choose one to see what it means."
      size="xl"
      initialFocus={start}
      closeOnBackdrop
    >
      <div
        ref={start}
        tabIndex={-1}
        role="group"
        aria-label="Glossary"
        // The same two columns at every size (the owner, T10): the words on the left, the meaning on the right, and each
        // column scrolls by itself. The search stands over the words it narrows; on a phone, over both.
        className="grid h-full min-h-0 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] grid-rows-[auto_minmax(0,1fr)] outline-none md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]"
      >
        <div className="col-span-2 border-0 border-solid border-line p-3 max-md:border-b md:col-span-1 md:border-e md:px-4 md:pt-4 md:pb-1">
          <label className={SEARCH}>
            <Search size={18} aria-hidden="true" className="shrink-0 text-muted" />
            <input
              className={SEARCH_INPUT}
              aria-label="Find a word"
              placeholder="Find a word"
              autoComplete="off"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                // Narrowing the list chooses its first match.
                const first = matches(e.target.value.trim().toLowerCase())[0];
                if (first) setPicked(first.word);
              }}
            />
            {query ? (
              <Button
                variant="quiet"
                iconOnly
                icon={<X size={18} />}
                className="-my-(--mc-border-width) -me-1"
                aria-label="Clear the search"
                onClick={(e) => {
                  setQuery("");
                  e.currentTarget.closest("label")?.querySelector("input")?.focus();
                }}
              />
            ) : null}
          </label>
        </div>
        <div
          ref={listRef}
          role="listbox"
          aria-label="Words"
          className="m-0 flex min-h-0 flex-col gap-0.5 overflow-y-auto overscroll-contain border-0 border-e border-solid border-line p-2 md:px-4 md:pt-2 md:pb-4"
          data-testid="glossary-list"
        >
          {list.map((e) => {
            const on = e.word === chosen;
            return (
              <button
                key={e.word}
                type="button"
                role="option"
                aria-selected={on}
                tabIndex={on ? 0 : -1}
                data-glossary-entry={e.word}
                onClick={() => setPicked(e.word)}
                onKeyDown={onListKey}
                className={`${CHOICE} min-h-(--mc-size-target) items-center px-[min(0.75rem,3vw)] py-1.5 text-(length:--mc-text-base)`}
              >
                {/* A long word breaks rather than run out of a narrow column at a big text size. */}
                <span className="min-w-0 [overflow-wrap:anywhere] hyphens-auto">{e.word}</span>
              </button>
            );
          })}
        </div>
        <section
          aria-live="polite"
          className="@container flex min-h-0 flex-col overflow-y-auto overscroll-contain p-4 md:col-start-2 md:row-span-2 md:row-start-1 md:p-6"
          data-testid="glossary-entry"
        >
          {entry ? (
            // A new word fades in over the last.
            <div key={entry.word} data-anim="fade" className="flex flex-col gap-4">
              {/* The word and its buttons on one row where there is room; where there isn't, its meaning comes before them. */}
              <div className="grid items-center gap-x-4 gap-y-3 @min-[34rem]:grid-cols-[minmax(0,1fr)_auto]">
                <h3 className="m-0 text-(length:--mc-text-xl) leading-tight tracking-(--mc-tracking-title)">
                  {entry.word}
                </h3>
                <p
                  className="m-0 max-w-[60ch] text-(length:--mc-text-lg) @min-[34rem]:col-span-2"
                  data-testid="glossary-definition"
                >
                  {entry.definition}
                </p>
                <div className="flex flex-wrap gap-(--mc-size-gap) @min-[34rem]:col-start-2 @min-[34rem]:row-start-1">
                  {read.supported ? (
                    <Button
                      variant="quiet"
                      icon={<Volume2 size={18} />}
                      onClick={() =>
                        read.read(`${entry.word}. ${entry.definition} ${entry.example.says} ${entry.pictureText}`)
                      }
                    >
                      Read aloud
                    </Button>
                  ) : null}
                  {onAdd ? (
                    <Button
                      icon={<Plus size={18} />}
                      onClick={() => {
                        closeGlossary();
                        onAdd(entry.word);
                      }}
                    >
                      Add to the board
                    </Button>
                  ) : null}
                </div>
              </div>
              <VoiceNotice />
              <div className="flex flex-col gap-3 rounded-(--mc-radius-lg) bg-surface p-4 md:p-5">
                <p className="m-0 text-(length:--mc-text-sm) font-semibold text-muted">Example</p>
                <div aria-hidden="true">
                  <EquationView latex={entry.example.latex} fontSize={26} decorative />
                </div>
                <p className="m-0">{entry.example.says}</p>
                <GlossaryPicture entry={entry} />
              </div>
            </div>
          ) : (
            <p className="m-auto max-w-[30ch] text-center text-muted">
              No word matches “{query.trim()}”. Try another spelling.
            </p>
          )}
        </section>
      </div>
    </Dialog>
  );
}
