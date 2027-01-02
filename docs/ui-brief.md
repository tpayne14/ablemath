# The UI overhaul: the owner's brief

**Read this before any UI work.** The owner gave it on 1 January 2027 and asked for it to be kept, because the overhaul takes many sessions. The work list is [`ui-inventory.md`](ui-inventory.md), one batch at a time. The values and rules are in [`design-system.md`](design-system.md) and `src/design/tokens.css`.

## 1. The owner's words

Kept word for word. When anything else in the repository disagrees with this, this wins.

> ui-inventory.md should have been updated recently and we are going to update the entire UI/UX one batch at a time from the list.
> This website needs to stand out as a modern, sleek, quiet and efficient interface. Everything should be nice to look at, including appearing/disappearing, moving, anything of the sort. There should always be smooth animations for those things i just mentioned and maybe other things i havent. People absolutely need to be impressed by this app. Everything needs to flow together well, every text size and spacing absolutely needs to fit in a cohesive, efficient way on the screen.
> A couple adjustments i think id like:
>
> 1. The default font should be Lexend i think, of course we should offer the others for visually impaired or dyslexic users
> 2. The name is now AbleMath and ive created some logos, attached here, let me know if you need other types of logo images
>
> Save this prompt for future reference because overhauling the UI will take multiple sessions and we need to remember these things. Impress me, dont let me down

Later the same day, about undo and redo, and then about every batch:

> Undo/redo dont need to be vertical, it just needs to be an efficient use of space while still in logical positioning

> As you go through these batches also dont be afraid to reorganize things. Everything needs to be organized in the most efficient way possible, so check for this in each batch/page/menu

On 2 January 2027, after batch 5's pictures were mostly of a phone:

> I do want to see that but the app will mostly be used on laptop

Later the same day, after batch 6, and then about where a mode's tools go on a laptop:

> Continue to do each batch, one after the other. When you finish just begin the next until all are complete. But make sure that even if i check in later i can see the before/after and videos from each batch

> Go with the side tools

The four logo files they attached are in [`docs/brand/`](brand/), unchanged: `mark.png`, `app-icon.png`, `logo-horizontal.png` and `logo-stacked.png`.

## 2. What they asked for, as rules

1. **One batch at a time,** in the order of [`ui-inventory.md`](ui-inventory.md). Say what changed, tick the items, and **go straight on to the next** without waiting for the owner, until all 21 are done (2 January 2027).
2. **Modern, sleek, quiet, efficient.** Every screen should impress, by being calm and exact rather than by decoration.
3. **Everything that appears, disappears or moves does it smoothly.** No exceptions except Reduce motion.
4. **One system.** Every text size and every space comes from the scale, and fits the screen without wrapping badly, clipping or leaving a hole.
5. **Lexend is the default font.** Atkinson Hyperlegible (low vision), OpenDyslexic (dyslexia) and the device's own font stay in Settings → Look and text, and in the class area's Display settings.
6. **The name is AbleMath,** with the owner's logo (section 6).
7. **Reorganize freely.** Every batch, page and menu is checked for whether it is organized in the most efficient way, not only for how it looks. Moving, merging, renaming, regrouping and taking away duplicates are all part of the work (section 5, step 2).

8. **Laptop first.** The app will mostly be used on a laptop, so every screen is designed, judged and shown to the owner at a laptop's size first (1366×650, a small school laptop less the browser's own bars, and 1440×780). Phone and tablet are still checked and shown, after it and smaller.

9. **Every batch goes in the gallery,** so the owner can look whenever they check in: https://claude.ai/artifact/3mYEqL3awhQD4mq3Zs4qoh (private to them). Its page is [`ui-gallery.html`](ui-gallery.html). For each batch: record the screens as they are **before** changing anything, and the same screens after, at a laptop's size first (1366×650, two pixels to one), as `NAME-before.webp` and `NAME-now.webp`; a clip of it moving (`motion.mp4`, under 30 seconds, with `window.__realMotion`) and its cover `poster.webp`. Add the batch at the top of the list in the page's script, and update the artifact with the page and that batch's files only (the others stay).
10. **On a laptop a mode's tools stand at the side,** not along the bottom (Geometry and Interactive graphing), so the figure or graph has the height. On a phone they stay along the bottom.

Accessibility does not bend for looks. The design system's rules still hold: target sizes, 4.5:1 text, 3:1 edges and focus, never color alone, keyboard, switch, dwell, voice and screen reader, 200% text, high contrast.

## 3. The look

**In one line:** white space, one blue, soft depth, and things that move like they have weight.

- **Quiet chrome.** A control has no outline. In a floating bar it has no fill either, until it is hovered, chosen or focused. The bar is the shape; its buttons are only their icons. Boxes never sit inside boxes.
- **One accent.** The logo's royal blue means "this is chosen" or "this is the main action", and nothing else. One primary button to a screen. Neutrals lean slightly blue, so the whole app reads as one family with the logo.
- **Depth is meaning.** Three heights: bars resting on the board (`--mc-shadow-sm`), what opens over them (`--mc-shadow`), dialogs (`--mc-shadow-lg`). In the dark theme, higher is also lighter (`raised`).
- **Corners nest.** A 10 px button inside 6 px of padding sits in a 16 px corner. Dialogs are 20 px.
- **Type does the work.** Four sizes cover nearly everything (14, 15, 18, 24). Titles are semibold and a little tighter; labels on controls are medium; running text is regular. If a screen needs a fifth size, the layout is wrong.
- **Icons are muted, words are not.** In a menu the icon is `muted` and the words are `fg`, so a list reads as words.
- **Chosen is always three things:** a tint or marker, a thin accent ring or underline, and heavier words.

## 4. How things move

The engine is [`src/ui/base/motion.ts`](../src/ui/base/motion.ts). Put `data-anim="…"` on the root of anything that is shown and hidden and it arrives **and leaves** smoothly. Nothing else is needed, and nothing in the app waits for it: React removes the element at once, and the engine shows a picture of it leaving.

| Kind                                       | For                                               | Feels like                                             |
| ------------------------------------------ | ------------------------------------------------- | ------------------------------------------------------ |
| `pop`                                      | Menus, flyouts, the floating Board panel          | Grows out of whatever was pressed, and goes back to it |
| `dialog`                                   | Dialogs                                           | Rises a little as the page dims                        |
| `sheet-end`, `sheet-start`, `sheet-bottom` | Panels from an edge                               | Slides in and out from its own side                    |
| `rise`, `drop`                             | A bar or message near the bottom, or the top      | Comes up from under, or down from above                |
| `collapse`                                 | A section's content, a notice, an error in a page | Opens the room it needs, and closes it                 |
| `fade`                                     | Tooltips, and anything that should only fade      | Fades                                                  |

- **What changes place slides.** The marker under a chosen segment, tab or tool is a [`Thumb`](../src/ui/base/Thumb.tsx): it slides to the next choice. Use it for any "one of several".
- **What is pressed gives.** Buttons shrink 3% while held (`PRESS` in `styles.ts`).
- **Arrive slowly, leave quickly.** 200 ms in for small things and 320 ms for large; 130 ms out. Curves are tokens; don't write your own.
- **Never animate for its own sake.** Nothing loops, bounces or flashes. No parallax, no confetti.
- **Reduce motion** makes all of it instant, and nothing may depend on having seen it.
- **Still to do, in the batches where they live:** lists that reorder (rows glide to their new place), moving between class screens, numbers that change.

## 5. Working on a batch

1. Read this file, then the batch. Look at every screen in it before changing anything: `npm run dev`, 1366×650 and 1440×780 first, then 390×844, light and dark.
2. **Ask of each screen, page and menu, before touching its looks:**
   - What is the one thing to do here, and is it the first and easiest thing to reach?
   - Is each thing where a person would look for it, beside what it belongs with, and in the order it is used?
   - Is anything in two places? Keep one, in the better place.
   - Can two menus, rows, steps or dialogs be one? Can a dialog be a choice in place? Can a press be saved?
   - What is used rarely, and can it sit one level down so that what is used daily has the room?
   - Can anything go? Do the words say it in the fewest plain words?
   - Then: does it line up, and does it move?

   Write down what you moved and why in section 7, so the owner can see it. What must survive any move: everything that could be done still can, by mouse, touch, keyboard, switch, dwell, voice and screen reader; keys keep their meaning; and names stay the same on a button, in its key hint, in the command field and by voice. If a move would undo something the owner asked for by name (the Decisions in [`roadmap.md`](roadmap.md)), propose it with the reason instead of doing it.

3. Use the base components and the shared classes in `src/ui/base/styles.ts` (`ISLAND`, `POPUP`, `FIELD`, `TRAY`, `PRESSED`, `OPENED`). A literal color, size, radius or shadow is a bug; Tailwind's own `text-sm`, `rounded-md`, `shadow-lg` and `font-bold` are tied to the tokens, but the token classes say what is meant.
4. What floats is `bg-raised`. What a person types in is `FIELD`. What opens has `data-anim`.
5. Check light, dark, high contrast, 200% text, Accessible sizes and Largest, and Reduce motion. Then the batch's tests. A change to a base component also needs the class tests (`npm run test:e2e-class`): Lexend is wide, and the class pages at 360 wide and 200% text are where a tight fit shows first. Let words wrap, and take side padding from `--mc-pad`, which shrinks there.
6. Add a line to section 7.

## 6. The logo

The owner's artwork is in [`docs/brand/`](brand/) as four PNGs. Everything the app uses is drawn from it as vectors:

- **In the app:** `Logo` and `LogoMark` ([`src/ui/brand/Logo.tsx`](../src/ui/brand/Logo.tsx)). Its deep blues lift by themselves in the dark and high-contrast themes (`--mc-brand-lift`).
- **In the browser:** `public/favicon.svg` (lifts on a dark tab bar) and `public/apple-touch-icon.png`, and the mark shown in `index.html` while the app downloads.
- **For anywhere else:** `docs/brand/*.svg`: the mark, the horizontal and stacked logos and the app icon, each for light and for dark pages, and the mark in plain black and plain white.
- **The word "AbleMath"** is set in Lexend SemiBold, turned into outlines. It is very nearly the lettering in the owner's artwork, and it makes the logo and the interface one family. If the owner has the original vector file, use its lettering instead.
- **Use:** clear space of half the mark's height all round; never under 16 px; never recolored, tilted, outlined or put on a busy picture.

## 7. Where it has got to

| Batch                            | State                | What changed                                                                                                                                                                                                                                                                                                                |
| -------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Foundations                   | Done, 1 January 2027 | Lexend; the logo as vectors; new colors, depth, corners, type scale and motion tokens in every theme; the motion engine; every base component. Also early from batch 2: the dock fits on one row at 1280 wide, opening Add no longer makes the bottom of the board jump, and undo, redo and the page controls share one row |
| 2. App shell                     | Done, 1 January 2027 | One place for each thing (below); short hints that are never cut off; tool bars that show whole and glide in; one look for every notice; error screens in the new look                                                                                                                                                      |
| 3. The board                     | Done, 1 January 2027 | The selection and its handles redrawn; objects arrive and leave smoothly; the bar and menu over a selection reorganized (below); the List, Details and messages quieter                                                                                                                                                     |
| 4. Writing, drawing and pictures | Done, 1 January 2027 | What a tool will put is shown under the pointer; messages are seen, not only heard; templates and worksheets land whole and centered; notes, cards, stickers and frames redrawn; the glossary laid out again                                                                                                                |
| 5. Math editors                  | Done, 1 January 2027 | One bar under every math editor, always whole and on the screen, with Done in one place; both math keyboards in the app's own look, and the big one whole on a phone; the calculator and the table editor redrawn; Details in the order things are done                                                                     |
| 6. Graphs                        | Done, 2 January 2027 | A new graph is drawn as it is typed; Interactive graphing is calmer and gives the graph more room, and nothing covers it; one wide row for each function; Details a little over half as long (below)                                                                                                                        |
| 7. Geometry                      | Done, 2 January 2027 | Tools at the side on a laptop, in Interactive graphing too: the figure is 556 px tall on a 650 px window instead of 424; every option opens whole and beside its shape, never over it; exact sizes, labels and panels laid out again (below)                                                                                |

**What moved in batch 2, and why:**

| What                            | Before                                                   | Now                                                                                | Why                                                       |
| ------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Settings                        | The gear's panel, and again in the main menu             | The gear only: a labeled panel, with "All settings" at its end                     | Two doors to overlapping settings; some rows had no label |
| Button size                     | A switch, then a check box under it                      | One choice: Compact, Accessible, Largest                                           | One press instead of two, and all three in sight          |
| The rows themselves             | Drawn three times, differently                           | The same rows (`settingRows.tsx`) in the panel, the full dialog and the class area | Learn it once                                             |
| Main menu                       | ☰, with the logo inside                                 | The logo is the button                                                             | A row saved; the brand always in sight                    |
| Unlock the background (teacher) | The gear's panel                                         | The Pages menu                                                                     | It is about the page, not the display                     |
| Undo, redo and pages            | Jumped to two rows with a second page                    | One row at any count: "Page 1", then "2 of 3"                                      | The corner no longer changes shape                        |
| Fit all and Full screen         | Nearly the same icon                                     | Two clearly different icons                                                        | They were mistaken for each other                         |
| + on a phone                    | At the far end of a dock that scrolls                    | Always in sight at the end of it                                                   | It is used most                                           |
| Board panel on a phone          | Two presses, in a menu                                   | One, at the top right                                                              | It is how a board is read and found                       |
| "Back to board" on a phone      | A floating button on a line of its own, beside a Close X | The panel's Close X, or the lit Board button above it                              | A third way to do one thing, and it pushed the panel down |
| Add                             | One long list that scrolled                              | Two columns on a wide screen                                                       | Every choice is in sight at once                          |
| Command field                   | The same suggestions always, some that could not run     | What fits what is selected                                                         | Every row does something                                  |
| Line width on a phone           | Three buttons, off the edge                              | One button that steps through them                                                 | The whole bar fits                                        |

**What moved in batch 3, and why:**

| What                                | Before                                                  | Now                                                                                                                                                          | Why                                         |
| ----------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| The bar over a locked object        | Every button, most of which only answered "it's locked" | Unlock, Listen, Read aloud and More (and Open question on a question), and the hint and Details say it is locked; after Unlock the keyboard is on the object | The one thing to do with it comes first     |
| The bar on a phone                  | Line width behind a Style button, in a box of its own   | One line-width button in the bar, which fades where there is more of it                                                                                      | A press saved, and a shape's whole bar fits |
| The bar on a tablet                 | Two rows, always keeping clear of the corner buttons    | One row, with the biggest text too; it keeps clear of them only where it would touch them                                                                    | There was room                              |
| The bar beside a very wide panel    | Squeezed to a sliver                                    | Under the panel, or not shown where there is no room at all                                                                                                  | It couldn't be used                         |
| The object menu                     | Headings over one or two rows; Delete out of sight      | No headings but "Show as"; Flip is in Arrange; Disconnect… only when something is connected; past the end of its bar when neither above nor below holds it   | Short enough to open whole                  |
| The Details button beside an object | A box and an arrow, as if it opened a new window        | The Board panel's icon; above the corner where it would cover the resize handle                                                                              | It opens that panel                         |
| The List                            | "Rectangle 1" and, beside it, "Rectangle"               | The kind only where the name doesn't say it                                                                                                                  | Quieter, and long names fit                 |
| A graph's connection point          | On the corner, under the resize handle                  | Just left of the corner, on the wire's path                                                                                                                  | Two things to press were on one spot        |
| A link's name beside an object      | Ran off the edge of a phone                             | Cut short to fit, or its icon alone                                                                                                                          | Half a button was out of reach              |
| The hint line with big buttons      | Half of it showed above the bar                         | Fades while the bar is over it                                                                                                                               | Half a line says nothing                    |
| "Copied" and other board messages   | At the bottom, on top of the dock                       | Under the top row, in the look of every notice                                                                                                               | They hid the tools                          |

On the board itself: the selection's outline stands a little outside the object instead of on its edge, each kind of handle has its own shape, and objects rise into place when added, pasted or brought back, and fade when deleted (not what was just drawn or typed by hand, which is already there).

**Decided by the owner (1 January 2027):** a phone's bar scrolls whole, ··· and Delete with it, as they first asked on 7 December 2026. Don't pin them.

**What moved in batch 4, and why:**

| What                                                                        | Before                                                                | Now                                                                                                                         | Why                                                       |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| "That isn't a picture", "That PDF couldn't be read", "Reading page 4 of 12" | Only spoken, to screen readers; the screen said nothing               | One notice under the top row (`boardNotice.ts`): a problem stays until closed, progress has a bar, good news goes by itself | Most people never knew why nothing happened               |
| Placing a note, formula, graph, number line, geometry or table              | A bare pointer                                                        | What it will put, at its size, under the pointer and while it is dragged                                                    | You see it before you press                               |
| The pen and the highlighter                                                 | A cross                                                               | Their tip: the color, and how wide it draws                                                                                 | The same                                                  |
| A template                                                                  | Started at the middle of the view and ran under the dock              | In the middle and whole, the view zoomed out if it must be                                                                  | Half of it was out of sight                               |
| A worksheet's page                                                          | At the top left, under the logo                                       | The same                                                                                                                    | The same                                                  |
| The Frayer model                                                            | Its oval covered "Non-examples"; four boxes sharing edges             | Headings clear of it; boxes with a space between                                                                            | It couldn't be read                                       |
| New page from template                                                      | A list of words                                                       | A gallery with a picture of each                                                                                            | A template is chosen by its shape                         |
| Locking the background again                                                | In the page menu, or by voice                                         | A "Lock it" button in sight while it is unlocked                                                                            | It was easy to leave unlocked                             |
| A picture held over the board                                               | Nothing                                                               | The board says "Drop the picture on the board"; a teacher's PDF becomes a worksheet                                         | It wasn't clear it could be dropped                       |
| Typing on a note                                                            | The note's own bar lay over it, and a click low on the note ended it  | The bar stands clear, and the whole note is the field                                                                       | You couldn't see what you typed                           |
| The glossary                                                                | A word could be read there, but a card made only from a second dialog | "Add to the board" beside the word                                                                                          | One press instead of starting again                       |
| Finding a word                                                              | In the title's row, and the small search jumped about as it narrowed  | Over the words it narrows; the small search keeps its size                                                                  | It belongs with them, and nothing moves under your finger |

**Found on the way:** in the dark theme a formula typed in text could not be seen (its ink and its highlight were the same color); a frame's name was under 3:1.

**Left as it is, because the owner asked for it:** the glossary's two columns on a phone (T10), and the small search panel that makes a card (P14).

**What moved in batch 5, and why:**

| What                                                                  | Before                                                                                                          | Now                                                                                                                                                 | Why                                                                      |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| The bar under what is typed (a formula, a system, a table, grid math) | Four different bars. On a phone they wrapped to as many as four rows, with Done alone on the last or cut off    | One bar (`EditorBar`): what is hard to type, then that editor's own actions, then Done. On a phone it is two rows with Done at the end of the first | Learn it once; Done is always in the same place                          |
| Where that bar stands                                                 | Beside the field, sometimes past the edge of the screen                                                         | Under what is typed and always on the screen; above it where there is no room                                                                       | Buttons were out of reach                                                |
| The calculator's bar                                                  | None while typing: only the Enter key worked a sum out. Nothing said how to start                               | "Type a sum" in its bar and on its empty line; "Work it out" and Done while typing                                                                  | It can be used with a mouse or a finger alone                            |
| The calculator's answer                                               | In a tag hanging under the calculator                                                                           | At the end of the line being typed                                                                                                                  | It is read where you are looking                                         |
| The calculator's earlier sums                                         | From the top, with the gap above the line                                                                       | Standing on the line, the newest nearest it; "(1)÷(2)" is "1÷2"                                                                                     | As on any calculator                                                     |
| Keyboard buttons                                                      | Three to a math box: ours, and the math field's own keyboard and menu. In Details ours only opened the keyboard | One, which puts the keyboard away again with a second press                                                                                         | Two did the same thing, and it was in the way with no button to close it |
| The standard math keyboard                                            | Gray in every theme; the first page had an integral, i, e and "for all"                                         | The app's colors in every theme; the first page has a fraction, absolute value and the comma of a point                                             | What algebra uses is in reach. The others are on its second page         |
| The big math keyboard on a phone                                      | Ran off the right edge, with Enter, ⌫, Clear and Hide out of sight                                              | Five keys across, each at least 44 px: a phone's number pad, and the letters in halves of a keyboard's rows                                         | It couldn't be used                                                      |
| The tools under a keyboard                                            | The standard keyboard lay over half of a button                                                                 | What it covers fades, and comes back                                                                                                                | Half a button is no use                                                  |
| A table's grip menus on a phone                                       | Slid behind the table's bar                                                                                     | Over everything, in the look of every other menu                                                                                                    | They couldn't be read                                                    |
| Moving a term in grid math                                            | Place here, Previous spot, Next spot, Cancel, in a bar that ran off a phone                                     | Previous spot, Next spot, Place here, Cancel (the keyboard still starts on Place here)                                                              | In the order they are used                                               |
| Writing in grid math                                                  | Move term and Delete box only                                                                                   | The fraction, power, root, pi and keyboard buttons, and Done, as in every other editor                                                              | On a computer there was no way to them                                   |
| Details: an equation                                                  | "Add a second equation" before "Start step by step"                                                             | Start step by step first                                                                                                                            | The main thing first                                                     |
| Details: a system                                                     | "Delete function 1" on a row of its own                                                                         | A trash button at the end of that function's line                                                                                                   | A row saved for each function                                            |
| Details: a math box                                                   | Small writing, with two buttons beside it                                                                       | Larger writing, with the two buttons inside its frame                                                                                               | The math is easier to read, and the box is wider                         |
| Details: the calculator's keys                                        | Rows of five or six that broke anywhere                                                                         | A number pad with the signs beside it, then functions, then = and clearing                                                                          | Keys are where a hand expects them                                       |
| Opening a section at the foot of Details                              | It opened out of sight                                                                                          | The panel moves to show it                                                                                                                          | It looked as if nothing had happened                                     |

**Found on the way:** in the dark theme the part of a fraction being typed was a white block with white writing in it; a square root was drawn with two lines over it; an equation with nothing in it could not be seen on the board (it is a dashed box now); the note over a calculator that is turned off was white in the dark theme.

**Left as it is, because the owner asked for it:** a system's Add and Delete function only in its edit menu (T44); the big keyboard only for motor needs, in a real keyboard's layout and under 45% of the screen (P8, P17); what the table's bar holds (20 December 2026).

**What moved in batch 6, and why:**

| What                                         | Before                                                                         | Now                                                                                                                                                             | Why                                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Interactive graphing: the board behind       | A heavy gray fog                                                               | A quiet veil of the board's own color (`--mc-veil`), the graph on a card with soft corners                                                                      | The graph is the only thing that asks to be looked at. Geometry and tiles have it too |
| The size of the graph there                  | 391 px tall on a 650 px laptop window                                          | 424 px (18% more area), and it stays in the middle when the Sliders panel opens beside it                                                                       | It is what the mode is for                                                            |
| A piece's options                            | A bar across the graph, over its numbers, with two alike Closed and Open pairs | A small panel beside the graph, level with the piece and titled with its name; a segment's ends say which is which. Under the graph where there is no side room | They never cover the graph                                                            |
| Taking a piece away                          | A dashed red line round the tools                                              | The tools become "Drop here to remove", then "Let go to remove it"                                                                                              | It says what it does                                                                  |
| The mode's hint                              | One long sentence on up to two lines                                           | One short line for what you are doing now                                                                                                                       | Read at a glance                                                                      |
| A new graph                                  | An empty dashed box with the field and its buttons over it                     | The graph itself, drawn as its function is typed, its field above it and its buttons under it                                                                   | You see what you will get, in its place                                               |
| A function's row                             | A narrow field, with a ··· menu beside it                                      | One wide framed field that holds the keyboard and read-aloud buttons; solid or dashed line is in the color menu                                                 | 30% more room to type on a laptop; one place for how a line looks                     |
| The sliders on a graph                       | They disappeared while the graph was edited, leaving a blank strip             | They stay, and move with the editor's own                                                                                                                       | Nothing jumps                                                                         |
| The editor on a phone                        | Over the graph                                                                 | Along the bottom, with the graph filling what is above; the board goes back after                                                                               | The graph could not be seen while it was changed                                      |
| Details: points, lines, shading              | A third of a screen for each line, and a sentence for each empty list          | One or two short lines each: its look, where it is, its trash button. "+ Line" is in the list's own title                                                       | With two functions and a few pieces, Details is 1,970 px long instead of 3,620        |
| Details: a slider's lowest, highest and step | Always open, three boxes for each slider                                       | Behind one button at the slider's end                                                                                                                           | Rarely needed                                                                         |
| Details: the view                            | Four boxes with long labels, then ten buttons                                  | "x −10 to 10", "y −10 to 10", and one row of zoom and move buttons                                                                                              | It reads as it is said                                                                |
| Details: Listen                              | Long instructions, over and over for each function                             | One line for them all, a worded Play, and the two jump buttons either side of the point's words                                                                 | Quieter; screen readers still hear the full help on each slider                       |

**Found on the way:** a piecewise function's pieces were joined by a line where they don't meet (the graph was wrong); in the dark theme color buttons showed a different color from the line they made; the Details button lay over a graph's equations; a tooltip lay over the graph each time a mode opened; a tapped graph could run off a phone's edge.

**Left as it is, because the owner asked for it:** a tool's options never cover the graph (1 January 2027); the numbers beside a dragged point with no box behind them, so the grid shows through.

**Still to do:** a new number line is 560 px wide at 100%, so a whole number fits at each tick; on a phone its right end is off the screen until the board is zoomed out.

**What moved in batch 7, and why:**

| What                                       | Before                                                                 | Now                                                                                                                                                               | Why                                                                                                                                                |
| ------------------------------------------ | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| A mode's tools on a laptop                 | Along the bottom, with a row kept free above them for their options    | A column at the left; zoom, undo and redo in a column at the right; a tool's options beside its button, with their names                                          | The owner's choice. Height is what a laptop is short of: a figure is 556 px tall on a 650 px window instead of 424, and a graph 556 instead of 424 |
| The Board panel while a mode is open       | Dead under the veil, still taking a quarter of the window              | Fades out, and is back when the mode closes                                                                                                                       | It can't be used there                                                                                                                             |
| A shape's Show, Style and Reset menus      | One item showing in a box that scrolled, on a laptop                   | Whole: two columns, and past the end of the bar where there is no room over or under it                                                                           | Everything in them can be seen at once                                                                                                             |
| A shape's bar                              | Over the lengths written beside the shape, and off the edge of a phone | Clear of the shape and its measurements; on a phone it scrolls                                                                                                    | Delete could not be reached on a phone                                                                                                             |
| A side's or angle's options                | A tall form over the shape it was for (382 px)                         | A small panel at the shape's side (216 px): one line to set it, one to write something instead, one for its marks, drawn as they look; Hide is the eye at the top | The shape is seen changing                                                                                                                         |
| Snap and labels                            | Its last choice was cut off at the foot of a laptop                    | All of it shows. On a phone it is under the figure, which moves up, not over it                                                                                   | What a switch does is seen as it is pressed                                                                                                        |
| Exact…                                     | Long stacks of labels, boxes and buttons that looked like plain words  | One line for each thing: its name, its box, its button. Turn 90° has arrows; a corner is written A ( 1 , 1 )                                                      | Quicker to read and a fifth shorter                                                                                                                |
| More shapes                                | Over the middle of the figure                                          | Beside the tools                                                                                                                                                  |                                                                                                                                                    |
| The words beside a dragged corner          | Its sides and angle a second time, off the edge of the figure          | Only what isn't written on the shape already, and always on the figure                                                                                            | Nothing is said twice                                                                                                                              |
| What a shape is kept as ("right triangle") | Written over its angle                                                 | Above, below or under it, clear of its measurements                                                                                                               | Both can be read                                                                                                                                   |
| The mode's hints                           | Two long lines                                                         | One short line for the tool in hand                                                                                                                               | Read at a glance                                                                                                                                   |
| The top of a mode on a phone               | Three rows                                                             | One row and the hint                                                                                                                                              | 50 px more for the figure                                                                                                                          |
| Details: a shape                           | Two labeled boxes for each corner, a long red button                   | A ( x , y ) on one line, a trash button at the title                                                                                                              | Three quarters as long                                                                                                                             |

**Found on the way:** opening a panel could leave the veil's clear window beside the figure instead of under it; the first thing in a mode could be measured before its tools had their place; a selected triangle's glow ended in long spikes.

**Left as it is, because the owner asked for it:** the shape's bar is one row that never wraps, in its order of 20 December 2026 (Q4).

**Next: batch 8, step-by-step solving, algebra tiles and the X-box.** Tile mode still has its tools along the bottom; it gets the same layout.

**For batch 9, scanning:** a part with one thing in it (the menu button) still takes a press to go into; it could be the thing itself. And the parts of the Settings panel are read as "Settings, part 3"; their own names (Theme, Buttons) would say more.
