/** For when what had the focus is gone (a row removed): the heading takes it, once the dialog has closed. */
export const focusHeading = () => requestAnimationFrame(() => document.querySelector("h1")?.focus());

/**
 * The same, only if nothing has the focus (someone who has already moved on to another control keeps it), and to the
 * first of these ids that is on the page: what comes next, so that the page doesn't jump back to its top.
 */
export const focusIfLost = (...ids: readonly string[]) =>
  requestAnimationFrame(() => {
    if (document.activeElement !== document.body) return;
    const next = ids.map((id) => document.getElementById(id)).find((el) => el !== null);
    (next ?? document.querySelector("h1"))?.focus();
  });
