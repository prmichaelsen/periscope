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
  // The layout viewport's height. iOS Safari can report innerHeight as the
  // visual height while the keyboard is up, so the root's clientHeight,
  // which the keyboard does not change, is used when it is larger.
  let full = Math.max(win.innerHeight, win.document?.documentElement?.clientHeight ?? 0);
  let top = 0;
  let bottom = full;
  const vv = win.visualViewport;
  // A pinch zoom also shrinks the visual viewport; that is not a keyboard.
  if (vv && Math.abs(vv.scale - 1) < 0.01) {
    // The box is the visual viewport itself: top offsetTop, height
    // vv.height. It is not cut to innerHeight. While the keyboard is up,
    // Safari pans the visual viewport down by about the keyboard's height
    // and can report innerHeight as the visual height; the cut then took
    // the keyboard off a second time and left a sheet about 80px tall at
    // the top of the screen, with no room for results (iPhone Safari with
    // the bottom address bar, 2026-12-19).
    top = Math.max(top, vv.offsetTop);
    bottom = vv.offsetTop + vv.height;
    full = Math.max(full, bottom);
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
  // `full` is not updated for the parent's viewport: a frame's own height
  // does not change with the keyboard, so `full - height` still measures it.
  const height = Math.max(0, Math.round(bottom) - top);
  return { top, height, keyboard: full - height >= KEYBOARD_MIN };
}

/**
 * Stops the page behind from scrolling, and returns the function that
 * undoes it. `overflow: hidden` on the root alone is not enough on iOS:
 * when the user taps a field inside a fixed sheet, Safari still scrolls a
 * page that is taller than the window to bring the field into view, and
 * the sheet, fitted to the visual viewport before that scroll, is left
 * floating above the keyboard with the page showing through below it.
 * So the body is pinned with `position: fixed` at its current scroll
 * offset (the page does not move), which leaves the document nothing to
 * scroll; the scroll position is put back when the lock is undone.
 */
export function lockPageScroll(): () => void {
  const root = document.documentElement;
  const body = document.body;
  const y = window.scrollY;
  const x = window.scrollX;
  const before = {
    rootOverflow: root.style.overflow,
    position: body.style.position,
    top: body.style.top,
    left: body.style.left,
    right: body.style.right,
    width: body.style.width,
    overflow: body.style.overflow,
  };
  root.style.overflow = "hidden";
  body.style.position = "fixed";
  body.style.top = `${-y}px`;
  body.style.left = `${-x}px`;
  body.style.right = "0";
  body.style.width = "100%";
  body.style.overflow = "hidden";
  return () => {
    root.style.overflow = before.rootOverflow;
    body.style.position = before.position;
    body.style.top = before.top;
    body.style.left = before.left;
    body.style.right = before.right;
    body.style.width = before.width;
    body.style.overflow = before.overflow;
    window.scrollTo(x, y);
  };
}

/**
 * The visible box, kept current while `active`. Null when inactive, or
 * before the first measure, so the caller falls back to the full window.
 * While active the document behind cannot scroll (see lockPageScroll).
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
    // and Safari's toolbar can still be moving after that, so a focus
    // change is measured again at 50, 300, 600 and 1000ms.
    const onFocus = () => {
      queue();
      for (const ms of [50, 300, 600, 1000]) timers.push(window.setTimeout(queue, ms));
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
    window.addEventListener("scroll", queue);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onFocus);
    const unlock = lockPageScroll();
    measure();
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach((t) => window.clearTimeout(t));
      for (const v of viewports) {
        v.removeEventListener("resize", queue);
        v.removeEventListener("scroll", queue);
      }
      window.removeEventListener("resize", queue);
      window.removeEventListener("scroll", queue);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onFocus);
      unlock();
    };
  }, [active]);
  return box;
}
