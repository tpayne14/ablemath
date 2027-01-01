/**
 * The Return key on MathLive's on-screen keyboard (the owner's report from an iPhone: it did nothing, and the
 * keyboard had no way to close). It asks the field to commit, as a line break typed in it; a physical Enter is
 * caught before that by each editor's own key handler. This makes the on-screen one do what Enter does there,
 * a frame later (once the field has taken in the keys before it), and puts the keyboard away.
 *
 * An editor with several fields passes `moveOn`: when it moves to its next field and returns true, that is all,
 * and the keyboard stays up. When it returns false (the last field), `run` finishes the editor as above, ahead of
 * anything the editor queues on losing the focus, so that it counts as finished by Return, not by clicking away.
 */
export function onVirtualReturn(field: HTMLElement, run: () => void, moveOn?: () => boolean): () => void {
  const handler = (e: Event) => {
    if ((e as InputEvent).inputType !== "insertLineBreak") return;
    e.preventDefault();
    // Now, not a frame later, as for Enter: the next key must land in the next field.
    if (moveOn?.()) return;
    // Before the keyboard hides (which can move the focus) and the field lets go of it.
    if (moveOn) requestAnimationFrame(run);
    window.mathVirtualKeyboard?.hide();
    // On a touch screen MathLive shows the keyboard again 300 ms after any focus in a field it still has focused
    // (and hiding refocuses it), so the keyboard came straight back (the owner's report from an iPhone): the
    // field has to let go of focus too.
    (field as HTMLElement).blur();
    if (!moveOn) requestAnimationFrame(run);
  };
  field.addEventListener("beforeinput", handler);
  return () => field.removeEventListener("beforeinput", handler);
}
