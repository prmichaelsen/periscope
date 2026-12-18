// ScrollHint: a chevron with a fade at one edge of a scroll box, shown
// only while content is hidden past that edge. It updates on scroll, on
// the box's resize and when the content changes.
//
// Put it inside a positioned parent of the scroll box, beside the box and
// not in it, so it stays at the edge while the content scrolls.
//
// The fade takes no taps. The chevron does: a tap scrolls one page toward
// its edge. It is aria-hidden: a screen reader reaches the hidden rows by
// swiping, and announcing the hint would only add noise.
import { type CSSProperties, type RefObject, useEffect, useState } from "react";
import { ChevronDown, ChevronUp } from "./icons";
import { type ScrollEdge, hintShown, metricsOf } from "./scroll";

/** Whether content is hidden past `edge` of the box `target` points at. */
export function useScrollHint(target: RefObject<HTMLElement | null>, edge: ScrollEdge, active = true): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = target.current;
    if (!el || !active) {
      setShown(false);
      return;
    }
    const check = () => setShown(hintShown(metricsOf(el), edge));
    // The box's own size, and each child's: a row that grows changes the
    // scroll height without changing the box.
    const RO = typeof ResizeObserver === "undefined" ? null : ResizeObserver;
    const sizes = RO ? new RO(check) : null;
    const watch = () => {
      if (!sizes) return;
      sizes.disconnect();
      sizes.observe(el);
      for (const child of Array.from(el.children)) sizes.observe(child);
    };
    const content = new MutationObserver(() => {
      watch();
      check();
    });
    content.observe(el, { childList: true, subtree: true, characterData: true });
    el.addEventListener("scroll", check, { passive: true });
    watch();
    check();
    return () => {
      el.removeEventListener("scroll", check);
      content.disconnect();
      sizes?.disconnect();
    };
  }, [target, edge, active]);
  return shown;
}

const base: CSSProperties = {
  position: "absolute",
  left: 0,
  right: 0,
  zIndex: 1,
  display: "flex",
  justifyContent: "center",
  pointerEvents: "none",
};

const chevron: CSSProperties = {
  pointerEvents: "auto",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: 44,
  minHeight: 44,
  cursor: "pointer",
};

export function ScrollHint({ target, edge, active = true }: {
  target: RefObject<HTMLElement | null>;
  edge: ScrollEdge;
  active?: boolean;
}) {
  const shown = useScrollHint(target, edge, active);
  if (!shown) return null;
  const top = edge === "top";
  const page = () => {
    const el = target.current;
    if (el) el.scrollBy({ top: (top ? -1 : 1) * Math.max(1, el.clientHeight - 48) });
  };
  return (
    <div
      data-part="scroll-hint"
      data-edge={edge}
      aria-hidden="true"
      style={{ ...base, ...(top ? { top: 0, alignItems: "flex-start" } : { bottom: 0, alignItems: "flex-end" }) }}
    >
      <span data-part="scroll-hint-chevron" onClick={page} style={chevron}>
        <span data-part="scroll-hint-icon" data-edge={edge} style={{ display: "inline-flex" }}>
          {top ? <ChevronUp /> : <ChevronDown />}
        </span>
      </span>
    </div>
  );
}
