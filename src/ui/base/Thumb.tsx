import { useLayoutEffect, useRef } from "react";
import { slideFrom } from "./motion";

/** Where the marker of each group last was, kept just long enough for its next place to slide from there. */
const last = new Map<string, { box: DOMRect; at: number }>();

/**
 * The marker behind the chosen one of several (a segment, a tab, the tool in hand): it slides to the next choice rather
 * than jumping, so the eye follows what changed. Put it inside the chosen item only, which must be `relative isolate`;
 * `group` is the same for every item of one control and for no other control on the page. With Reduce motion it is
 * simply there. Drawn only: what is chosen is said by `aria-checked`, `aria-selected` or `aria-pressed`.
 */
export function Thumb({ group, className = "" }: { group: string; className?: string }) {
  const el = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const marker = el.current;
    if (!marker) return;
    const from = last.get(group);
    last.delete(group);
    if (from && performance.now() - from.at < 100) slideFrom(marker, from.box);
    return () => {
      last.set(group, { box: marker.getBoundingClientRect(), at: performance.now() });
    };
  }, [group]);
  return <span ref={el} aria-hidden="true" className={`mc-thumb pointer-events-none absolute -z-10 ${className}`} />;
}
