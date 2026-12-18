// The part of this window the user can see: the layout viewport minus
// whatever an on-screen keyboard covers. A phone keyboard does not shrink
// the layout viewport on iOS, so a `position: fixed` sheet anchored to
// the bottom ends up under the keyboard. The visual viewport does shrink
// (and may pan), so a bottom sheet is fitted to this box instead.
//
// When the page runs in a same-origin iframe, the frame's own visual
// viewport does not change when the keyboard opens, so the box is also
// cut to the parent's visual viewport.
import { useEffect, useState } from "react";

export type VisibleBox = {
  /** Top of the visible area, in this window's fixed coordinates (px). */
  top: number;
  /** Height of the visible area (px). */
  height: number;
  /** True when a keyboard (or anything else) covers 150px or more. */
  keyboard: boolean;
};

/** Height below which a covered strip is not a keyboard. */
const KEYBOARD_MIN = 150;

export function visibleBox(win: Window = window): VisibleBox {
  const full = win.innerHeight;
  let top = 0;
  let bottom = full;
  const vv = win.visualViewport;
  // A pinch zoom also shrinks the visual viewport; that is not a keyboard.
  if (vv && Math.abs(vv.scale - 1) < 0.01) {
    top = Math.max(top, vv.offsetTop);
    bottom = Math.min(bottom, vv.offsetTop + vv.height);
  }
  try {
    const parent = win.parent;
    const frame = win.frameElement;
    const pvv = parent !== win ? parent.visualViewport : null;
    if (frame && pvv && Math.abs(pvv.scale - 1) < 0.01) {
      const r = frame.getBoundingClientRect();
      top = Math.max(top, pvv.offsetTop - r.top);
      bottom = Math.min(bottom, pvv.offsetTop + pvv.height - r.top);
    }
  } catch {
    /* a cross-origin parent: this window's own viewport is all we know */
  }
  top = Math.max(0, Math.round(top));
  const height = Math.max(0, Math.round(bottom) - top);
  return { top, height, keyboard: full - height >= KEYBOARD_MIN };
}

/**
 * The visible box, kept current while `active`. Null when inactive, or
 * before the first measure, so the caller falls back to the full window.
 * While active the document behind cannot scroll: iOS would otherwise
 * scroll the page to bring a focused field into view and drag a fixed
 * sheet with it.
 */
export function useVisibleBox(active: boolean): VisibleBox | null {
  const [box, setBox] = useState<VisibleBox | null>(null);
  useEffect(() => {
    if (!active) {
      setBox(null);
      return;
    }
    let raf = 0;
    const timers: number[] = [];
    const measure = () => {
      const next = visibleBox();
      setBox((prev) =>
        prev && prev.top === next.top && prev.height === next.height && prev.keyboard === next.keyboard ? prev : next);
    };
    const queue = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    // iOS reports the new viewport late, after the keyboard has slid up,
    // so a focus change is measured again at 50ms and 300ms.
    const onFocus = () => {
      queue();
      timers.push(window.setTimeout(queue, 50), window.setTimeout(queue, 300));
    };
    const viewports: VisualViewport[] = [];
    if (window.visualViewport) viewports.push(window.visualViewport);
    try {
      if (window.parent !== window && window.frameElement && window.parent.visualViewport) {
        viewports.push(window.parent.visualViewport);
      }
    } catch {
      /* a cross-origin parent */
    }
    for (const v of viewports) {
      v.addEventListener("resize", queue);
      v.addEventListener("scroll", queue);
    }
    window.addEventListener("resize", queue);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onFocus);
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    measure();
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach((t) => window.clearTimeout(t));
      for (const v of viewports) {
        v.removeEventListener("resize", queue);
        v.removeEventListener("scroll", queue);
      }
      window.removeEventListener("resize", queue);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onFocus);
      root.style.overflow = before;
    };
  }, [active]);
  return box;
}
