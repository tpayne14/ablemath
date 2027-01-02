/** How many frames (about half a second) a new field keeps asking for focus. */
const TRIES = 30;

/**
 * Puts focus in a math field that has just appeared, and keeps asking each
 * frame for a moment until it has it. MathLive moves focus in on a timer and
 * gives up if anything else took focus in between, so on a busy computer a
 * new field could otherwise be left without it, and what's typed or said next
 * would go somewhere else. Stops once the field has focus, or `done()` says
 * editing ended (focus was taken on purpose). Returns a function that stops it.
 */
export function focusField(el: HTMLElement, done: () => boolean = () => false): () => void {
  let frame = 0;
  let tries = 0;
  const attempt = () => {
    frame = 0;
    if (done() || document.activeElement === el) return;
    focusNow(el);
    if (++tries < TRIES) frame = requestAnimationFrame(attempt);
  };
  focusNow(el);
  frame = requestAnimationFrame(attempt);
  return () => cancelAnimationFrame(frame);
}

/**
 * Focuses a math field now. MathLive puts focus in the hidden input that takes
 * its typing a moment later, on a timer, but an iPad only lets focus move while
 * a tap is being handled: from the timer it stayed where it was, and what was
 * typed next went to the board. So that input is focused here and now.
 *
 * It is focused first, not the field: asked through the field, MathLive notes
 * the box that had focus until then, and if a quick hand is back in that box
 * when the timer runs out, it takes it for one that hasn't moved yet and pulls
 * the focus away from it ("4", Enter, "x" put the x beside the 4).
 */
function focusNow(el: HTMLElement) {
  const input = el.shadowRoot?.querySelector<HTMLElement>(".ML__keyboard-sink");
  input?.focus({ preventScroll: true });
  if (!input || document.activeElement !== el) el.focus();
}
