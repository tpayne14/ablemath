import { useEffect, useRef } from "react";
import { announce } from "../a11y/announcer";
import { useSettings } from "../settings/settings";
import { scanKeysHeld, useScan } from "./scanState";
import { createScanner, isTypingTarget, typingBar, type Box, type ScanBoard, type ScanNode } from "./scanning";
import { useBigKeyboard } from "../ui/math/bigKeyboard";
import { raise } from "../ui/topLayer";
import { showKeyboard, switchKey } from "./typing";

/** The ring over what is being scanned: a thick outline with a hatched fill (`.mc-scan-ring` in index.css). */
function createRing() {
  let el: HTMLElement | null = null;
  let node: ScanNode | null = null;
  const place = (box: Box | null) => {
    if (!box) {
      el?.remove();
      el = null;
      return;
    }
    if (!el) {
      el = document.createElement("div");
      el.className = "mc-scan-ring mc-raised";
      el.setAttribute("aria-hidden", "true");
      document.body.append(el);
    }
    Object.assign(el.style, {
      left: `${box.left}px`,
      top: `${box.top}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
    });
    el.dataset.kind = node?.kind ?? "";
    // Over an open dialog, and over the scanning panel while it is on one of its buttons.
    raise(el, node?.kind === "back" || node?.kind === "exit");
  };
  const onResize = () => node && place(node.box());
  window.addEventListener("resize", onResize);
  return {
    show(box: Box | null, next: ScanNode | null) {
      node = next;
      place(box);
    },
    destroy() {
      window.removeEventListener("resize", onResize);
      place(null);
    },
  };
}

/** The box being typed in, as a whole: its math field or text editor, not the little element inside it. */
function fieldBox(el: Element | null): Box | null {
  const box = el?.closest("math-field,.mc-text-editor,textarea,input") ?? el;
  const r = box?.getBoundingClientRect();
  return r && r.width > 0 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
}

/**
 * Switch scanning, while the setting is on (Settings → Switches and dwell). In a text or math field the ring goes to a
 * small panel beside the box (Done typing, Keyboard, Exit scanning), then the on-screen keyboard once it is open.
 * With "While typing, switch keys: keep scanning" the two keys still drive the ring there, so one switch is enough;
 * with "type" they type, and the switch reaches the panel with Alt held: Alt + the key that chooses chooses, Alt + the
 * key that moves on (two switches) moves on; one switch's ring moves by itself. Escape is Done typing and Alt + K
 * is Keyboard, typed. Keys are held back from the page (no click on a focused button, no shortcut) so a switch
 * never does two things.
 */
export function useScanning(board: ScanBoard): void {
  const mode = useSettings((s) => s.scanning);
  const boardRef = useRef(board);
  useEffect(() => {
    boardRef.current = board;
  }, [board]);
  useEffect(() => {
    if (mode === "off") return;
    const ring = createRing();
    const scanner = createScanner({
      mode: () => (useSettings.getState().scanning === "two" ? "two" : "one"),
      intervalMs: () => useSettings.getState().scanIntervalMs,
      board: {
        objects: () => boardRef.current.objects(),
        box: (id) => boardRef.current.box(id),
        select: (id) => boardRef.current.select(id),
      },
      highlight: ring.show,
      onState: (state) => useScan.setState({ state }),
      announce: (text) => announce(text, "polite"),
    });
    useScan.setState({ controls: { back: scanner.back, exit: scanner.exit } });

    /** What this key is to scanning (see `switchKey`): the settings are read as they are now. */
    const classify = (e: KeyboardEvent) => {
      const { scanning, typingKeys, scanKeyNext, scanKeySelect } = useSettings.getState();
      return switchKey(e, {
        inField: isTypingTarget(e.target),
        active: scanner.state().active,
        scanning,
        typingKeys,
        scanKeyNext,
        scanKeySelect,
      });
    };
    const claim = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (scanKeysHeld()) return;
      const key = classify(e);
      if (!key) return;
      claim(e);
      if (e.repeat) return;
      if (key === "keyboard") return showKeyboard();
      const started = scanner.state().active;
      if (key === "next") scanner.next();
      else scanner.select();
      // Started from inside a box: the ring goes to the typing panel, as if the box had just been focused.
      if (!started && isTypingTarget(e.target)) onFocus();
    };
    // A key's release can click a focused button (Space does), so it is held back too.
    const onKeyUp = (e: KeyboardEvent) => {
      if (scanKeysHeld()) return;
      if (classify(e)) claim(e);
    };
    const onFocus = () => {
      const field = isTypingTarget(document.activeElement) ? document.activeElement : null;
      scanner.typing(field !== null);
      if (!field) useScan.setState({ field: null, ownBar: false });
      // An editor's bar is drawn a moment after its box takes the focus; then the typing panel, where there is none.
      setTimeout(() => {
        const now = isTypingTarget(document.activeElement) && scanner.state().typing;
        useScan.setState({ field: now ? fieldBox(document.activeElement) : null, ownBar: now && typingBar() !== null });
      }, 30);
      // The panel is drawn (or a popup the box had open is gone) after this: read the level again once it is.
      setTimeout(() => scanner.refresh(), 80);
    };
    const onBlur = () => setTimeout(onFocus);
    const onMove = () => {
      if (useScan.getState().field) useScan.setState({ field: fieldBox(document.activeElement) });
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("resize", onMove);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onBlur);
    onFocus();
    // The on-screen keyboard coming or going changes what a box being typed in can scan: read the level again once drawn.
    let lastShown = useBigKeyboard.getState().height > 0;
    const stopKeyboard = useBigKeyboard.subscribe((s) => {
      if (s.height > 0 === lastShown) return;
      lastShown = s.height > 0;
      setTimeout(() => scanner.refresh(), 60);
    });
    return () => {
      stopKeyboard();
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("resize", onMove);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onBlur);
      scanner.destroy();
      ring.destroy();
      useScan.setState({
        state: { active: false, label: "", kind: null, depth: 0, typing: false },
        field: null,
        controls: {},
      });
    };
  }, [mode]);
}
