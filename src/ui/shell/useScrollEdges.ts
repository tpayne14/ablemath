import { useEffect, type RefObject } from "react";

/**
 * Marks a row that scrolls sideways with the ends that have more past them (`data-more="start end"`), so `mc-scroll-fade`
 * (index.css) can fade it out there: a button cut off by an edge looks like a mistake, one that fades looks like more.
 */
export function useScrollEdges(row: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const mark = () => {
      const past = Math.abs(el.scrollLeft);
      const left = el.scrollWidth - el.clientWidth - past;
      el.setAttribute("data-more", [past > 1 ? "start" : "", left > 1 ? "end" : ""].join(" ").trim());
    };
    mark();
    el.addEventListener("scroll", mark, { passive: true });
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(mark);
    sizes?.observe(el);
    for (const child of el.children) sizes?.observe(child);
    return () => {
      el.removeEventListener("scroll", mark);
      sizes?.disconnect();
      el.removeAttribute("data-more");
    };
  }, [row]);
}
