// The sheet sits directly on the phone keyboard: its bottom edge is the
// visual viewport's bottom, with no strip of page between them, even when
// the page behind was scrolled before the sheet opened (2026-12-18: on
// iPhone Safari the demo's sheet floated above the keyboard).
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Periscope } from "../src";

type FakeViewport = EventTarget & { height: number; width: number; offsetTop: number; offsetLeft: number; scale: number };

const W = 390;
const H = 844;

function fakeViewport(): FakeViewport {
  const vv = new EventTarget() as FakeViewport;
  Object.assign(vv, { width: W, height: H, offsetTop: 0, offsetLeft: 0, scale: 1 });
  return vv;
}

let vv: FakeViewport;
let scrollTo: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers();
  vv = fakeViewport();
  Object.defineProperty(window, "visualViewport", { configurable: true, value: vv });
  Object.defineProperty(window, "innerWidth", { configurable: true, value: W });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: H });
  // The page behind is scrolled to its foot, as in the originator's screenshot.
  Object.defineProperty(window, "scrollY", { configurable: true, value: 1200 });
  Object.defineProperty(window, "scrollX", { configurable: true, value: 0 });
  scrollTo = vi.fn();
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function openSheet() {
  const utils = render(
    <Periscope
      open
      onClose={() => {}}
      onSelect={() => {}}
      items={["Profile", "Settings", "Billing"]}
      getKey={(s) => s}
      getLabel={(s) => s}
      title="Go to"
      layout="sheet"
    />,
  );
  const scrim = document.querySelector<HTMLElement>("[data-periscope]")!;
  return { ...utils, scrim, field: screen.getByRole("combobox") };
}

/** The scrim's bottom edge in fixed coordinates, from the styles it was given. */
const bottomOf = (el: HTMLElement) => parseFloat(el.style.top) + parseFloat(el.style.height);

/** The keyboard slides up: the visual viewport shrinks (and may pan). */
function keyboardUp(height: number, offsetTop: number) {
  vv.height = height;
  vv.offsetTop = offsetTop;
  act(() => {
    vv.dispatchEvent(new Event("resize"));
    vi.advanceTimersByTime(1100);
  });
}

describe("the sheet on the keyboard, at 390x844", () => {
  it("fills the window while the keyboard is down", () => {
    const { scrim } = openSheet();
    expect(scrim.style.top).toBe("0px");
    expect(bottomOf(scrim)).toBe(H);
    expect(scrim.dataset.keyboard).toBe("down");
  });

  it("ends at the visual viewport's bottom when the keyboard comes up", () => {
    const { scrim, field } = openSheet();
    act(() => {
      field.focus();
      fireEvent.focusIn(field);
    });
    keyboardUp(495, 0);
    expect(scrim.dataset.keyboard).toBe("up");
    expect(bottomOf(scrim)).toBe(495);
  });

  it("follows the visual viewport when Safari pans it down", () => {
    const { scrim } = openSheet();
    keyboardUp(495, 94);
    expect(scrim.style.top).toBe("94px");
    expect(bottomOf(scrim)).toBe(94 + 495);
  });

  it("keeps the full visual height when Safari reports innerHeight as the visual height", () => {
    // iPhone Safari with the bottom address bar, 2026-12-19: the keyboard
    // (349px) pans the visual viewport down by its height, and innerHeight
    // drops to the visual height. Cutting the box to innerHeight took the
    // keyboard off twice and left a 146px sheet with no room for results.
    const { scrim, field } = openSheet();
    act(() => {
      field.focus();
      fireEvent.focusIn(field);
    });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 495 });
    keyboardUp(495, 349);
    expect(scrim.style.top).toBe("349px");
    expect(scrim.style.height).toBe("495px");
    expect(bottomOf(scrim)).toBe(349 + 495);
    expect(scrim.dataset.keyboard).toBe("up");
  });

  it("measures again when the window scrolls, not only on viewport events", () => {
    const { scrim } = openSheet();
    vv.height = 495;
    vv.offsetTop = 40;
    act(() => {
      window.dispatchEvent(new Event("scroll"));
      vi.advanceTimersByTime(50);
    });
    expect(bottomOf(scrim)).toBe(40 + 495);
  });

  it("measures again up to a second after the field takes focus", () => {
    const { scrim, field } = openSheet();
    act(() => {
      fireEvent.focusIn(field);
      vi.advanceTimersByTime(400);
    });
    // Safari's toolbar settles late; no viewport event fires for it.
    vv.height = 495;
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(bottomOf(scrim)).toBe(495);
  });
});

describe("the page behind is pinned while the sheet is open", () => {
  it("pins the body at its scroll offset, so Safari has nothing to scroll", () => {
    openSheet();
    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(document.body.style.position).toBe("fixed");
    expect(document.body.style.top).toBe("-1200px");
    expect(document.body.style.width).toBe("100%");
  });

  it("puts the page back where it was when the sheet closes", () => {
    const { unmount } = openSheet();
    unmount();
    expect(document.body.style.position).toBe("");
    expect(document.body.style.top).toBe("");
    expect(document.documentElement.style.overflow).toBe("");
    expect(scrollTo).toHaveBeenCalledWith(0, 1200);
  });
});
