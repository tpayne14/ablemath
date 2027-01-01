import { Unplug } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { disconnectWire } from "../../canvas/svg/disconnectWire";
import { linkKey, wireName, wiresOfObject } from "../../doc/connections";
import type { Link, WorkspaceDocument } from "../../doc/types";
import { useConnectMode } from "../connectMode";
import { Button } from "../base";

/**
 * The bar over a chosen wire: its one action, Disconnect. It stands where the context bar of a selected object
 * would, just under the middle of the wire (above it at the bottom of the window).
 */
export function WireBar({ doc, onDisconnect }: { doc: WorkspaceDocument; onDisconnect(link: Link): boolean }) {
  const chosen = useConnectMode((s) => s.wire);
  const link = chosen ? wiresOfObject(doc, chosen.from).find((l) => linkKey(l) === chosen.key) : undefined;
  const bar = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!link) return;
    let frame = 0;
    const place = () => {
      const el = bar.current;
      const handle = document.querySelector(".mc-wire-handle button");
      if (el && handle) {
        const at = handle.getBoundingClientRect();
        const left = at.left + at.width / 2 - el.offsetWidth / 2;
        const below = at.bottom + 8;
        const top = below + el.offsetHeight > window.innerHeight - 8 ? at.top - el.offsetHeight - 8 : below;
        el.style.left = `${Math.round(Math.max(8, Math.min(left, window.innerWidth - el.offsetWidth - 8)))}px`;
        el.style.top = `${Math.round(Math.max(8, top))}px`;
        el.style.visibility = "visible";
      }
      frame = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [link]);

  if (!link) return null;
  return (
    <div
      ref={bar}
      role="toolbar"
      aria-label={`${wireName(doc, link)} tools`}
      data-testid="context-bar"
      data-anim="rise"
      data-floating-bar=""
      className="mc-island fixed top-0 left-0 z-(--mc-z-bar) flex w-max items-center gap-(--mc-size-gap) rounded-(--mc-radius-lg) border border-line bg-raised p-(--mc-inset) shadow-(--mc-shadow)"
      style={{ visibility: "hidden" }}
    >
      <Button data-bar-item="" icon={<Unplug size={18} />} onClick={() => disconnectWire(doc, link, onDisconnect)}>
        Disconnect
      </Button>
    </div>
  );
}
