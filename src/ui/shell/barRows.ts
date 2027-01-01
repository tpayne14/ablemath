/** Hides (by sight only) each separator in `bar` that has no button beside it on both sides of its own line. */
export function markRowEnds(bar: HTMLElement) {
  const items = [...bar.querySelectorAll<HTMLElement>("button, [data-bar-separator]")];
  for (let i = 0; i < items.length; i++) {
    const line = items[i]!;
    if (!line.hasAttribute("data-bar-separator")) continue;
    const box = line.getBoundingClientRect();
    const beside = (step: 1 | -1) => {
      for (let j = i + step; j >= 0 && j < items.length; j += step) {
        const other = items[j]!.getBoundingClientRect();
        // Not a button that is hidden, or a separator.
        if (!other.width || items[j]!.hasAttribute("data-bar-separator")) continue;
        const middle = other.top + other.height / 2;
        return middle > box.top - 6 && middle < box.bottom + 6 && (other.left - box.left) * step > 0;
      }
      return false;
    };
    line.toggleAttribute("data-row-end", !(beside(-1) && beside(1)));
  }
}
