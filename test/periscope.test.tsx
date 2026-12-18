import { act, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { Periscope, ScrollHint } from "../src";

const FRUIT = ["Apple", "Apricot", "Avocado", "Banana", "Blueberry", "Cherry"];

function setup(layout: "sheet" | "modal", extra: Partial<Parameters<typeof Periscope<string>>[0]> = {}) {
  const onSelect = vi.fn();
  const onClose = vi.fn();
  render(
    <Periscope
      open
      onClose={onClose}
      onSelect={onSelect}
      items={FRUIT}
      getKey={(f) => f}
      getLabel={(f) => f}
      title="Fruit"
      placeholder="Find a fruit"
      layout={layout}
      {...extra}
    />,
  );
  const field = screen.getByRole("combobox");
  const options = () => screen.queryAllByRole("option");
  const activeLabel = () => {
    const id = field.getAttribute("aria-activedescendant");
    return id ? document.getElementById(id)?.textContent : undefined;
  };
  return { field, options, activeLabel, onSelect, onClose };
}

const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const key = (field: HTMLElement, k: string) => fireEvent.keyDown(field, { key: k });

describe("upward stacking (the sheet)", () => {
  it("puts the field at the bottom, under the list", () => {
    const { field } = setup("sheet");
    const list = screen.getByRole("listbox");
    // The field comes after the list in the document: it is the foot.
    expect(list.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(field.closest('[data-part="foot"]')).not.toBeNull();
  });

  it("stacks the list upward: best match first in the DOM, laid out column-reverse", () => {
    const { field, options } = setup("sheet");
    type(field, "a");
    expect(options().map((o) => o.textContent)).toEqual(["Apple", "Apricot", "Avocado"]);
    expect(screen.getByRole("listbox").style.flexDirection).toBe("column-reverse");
    const body = document.querySelector<HTMLElement>('[data-part="body"]')!;
    expect(body.style.flexDirection).toBe("column-reverse");
  });

  it("does not focus the field on open, so the phone keyboard stays down", () => {
    const { field } = setup("sheet");
    expect(document.activeElement).not.toBe(field);
  });
});

describe("the modal", () => {
  it("puts the field on top, focused, with the list running down", () => {
    const { field } = setup("modal");
    expect(document.activeElement).toBe(field);
    const list = screen.getByRole("listbox");
    expect(field.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(list.style.flexDirection).toBe("column");
  });
});

describe("the keyboard model", () => {
  it("highlights nothing until the user types, then the best match", () => {
    const { field, activeLabel } = setup("sheet");
    expect(field.getAttribute("aria-activedescendant")).toBeNull();
    type(field, "b");
    expect(activeLabel()).toBe("Banana");
    type(field, "bl");
    expect(activeLabel()).toBe("Blueberry");
  });

  it("in the sheet, Up moves to the next match (above) and Down back, wrapping", () => {
    const { field, activeLabel } = setup("sheet");
    type(field, "a");
    key(field, "ArrowUp");
    expect(activeLabel()).toBe("Apricot");
    key(field, "ArrowDown");
    expect(activeLabel()).toBe("Apple");
    key(field, "ArrowDown");
    expect(activeLabel()).toBe("Avocado");
  });

  it("in the modal, Down moves to the next match", () => {
    const { field, activeLabel } = setup("modal");
    type(field, "a");
    key(field, "ArrowDown");
    expect(activeLabel()).toBe("Apricot");
    key(field, "ArrowUp");
    key(field, "ArrowUp");
    expect(activeLabel()).toBe("Avocado");
  });

  it("marks the highlighted option aria-selected", () => {
    const { field, options } = setup("sheet");
    type(field, "a");
    key(field, "ArrowUp");
    expect(options().map((o) => o.getAttribute("aria-selected"))).toEqual(["false", "true", "false"]);
  });

  it("Enter picks the highlighted row and closes", () => {
    const { field, onSelect, onClose } = setup("sheet");
    type(field, "a");
    key(field, "ArrowUp");
    key(field, "Enter");
    expect(onSelect).toHaveBeenCalledWith("Apricot");
    expect(onClose).toHaveBeenCalled();
  });

  it("Enter does nothing while no row is highlighted", () => {
    const { field, onSelect } = setup("sheet");
    key(field, "Enter");
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("Escape closes", () => {
    const { onClose } = setup("modal");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("a click on the scrim closes and a click on a row picks it", () => {
    const { onSelect, onClose } = setup("sheet");
    fireEvent.click(screen.getByText("Cherry"));
    expect(onSelect).toHaveBeenCalledWith("Cherry");
    fireEvent.click(document.querySelector("[data-periscope]")!);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("says when nothing matches and hides the empty listbox", () => {
    const { field } = setup("sheet");
    type(field, "zzz");
    expect(screen.getByText("Nothing matches.", { selector: '[data-part="empty"]' })).toBeTruthy();
    expect(screen.getByRole("listbox", { hidden: true }).hidden).toBe(true);
    expect(field.getAttribute("aria-expanded")).toBe("false");
  });

  it("uses a caller's match function and row renderer", () => {
    const { field, options } = setup("sheet", {
      match: (f: string, q: string) => (f.toLowerCase().includes(q.toLowerCase()) ? 10 - f.length : 0),
      renderItem: (f: string, s) => <b>{s.active ? `> ${f}` : f}</b>,
    });
    type(field, "rr");
    expect(options().map((o) => o.textContent)).toEqual(["> Cherry", "Blueberry"]);
  });

  it("drops the default look when unstyled", () => {
    setup("sheet", { unstyled: true });
    const root = document.querySelector("[data-periscope]")!;
    expect(root.classList.contains("periscope")).toBe(false);
  });
});

function fakeScroll(el: HTMLElement, scrollHeight: number, clientHeight: number, scrollTop: number) {
  Object.defineProperty(el, "scrollHeight", { configurable: true, value: scrollHeight });
  Object.defineProperty(el, "clientHeight", { configurable: true, value: clientHeight });
  Object.defineProperty(el, "scrollTop", { configurable: true, writable: true, value: scrollTop });
}

describe("the scroll hint", () => {
  function Box() {
    const ref = useRef<HTMLDivElement>(null);
    return (
      <div style={{ position: "relative" }}>
        <div ref={ref} data-testid="box" style={{ display: "flex", flexDirection: "column-reverse" }}>
          <div>row</div>
        </div>
        <ScrollHint target={ref} edge="top" />
      </div>
    );
  }

  it("shows while rows are hidden above an upward list and hides at the top", () => {
    render(<Box />);
    const box = screen.getByTestId("box");
    expect(document.querySelector('[data-part="scroll-hint"]')).toBeNull();
    fakeScroll(box, 1000, 400, 0);
    act(() => { fireEvent.scroll(box); });
    expect(document.querySelector('[data-part="scroll-hint"][data-edge="top"]')).not.toBeNull();
    fakeScroll(box, 1000, 400, -600);
    act(() => { fireEvent.scroll(box); });
    expect(document.querySelector('[data-part="scroll-hint"]')).toBeNull();
  });

  it("is aria-hidden", () => {
    render(<Box />);
    const box = screen.getByTestId("box");
    fakeScroll(box, 1000, 400, 0);
    act(() => { fireEvent.scroll(box); });
    expect(document.querySelector('[data-part="scroll-hint"]')!.getAttribute("aria-hidden")).toBe("true");
  });

  it("appears in the Periscope sheet when the list overflows, never in the modal", () => {
    setup("sheet");
    const body = document.querySelector<HTMLElement>('[data-part="body"]')!;
    fakeScroll(body, 900, 300, 0);
    act(() => { fireEvent.scroll(body); });
    expect(document.querySelector('[data-part="scroll-hint"]')).not.toBeNull();
  });

  it("is not drawn in the modal", () => {
    setup("modal");
    const body = document.querySelector<HTMLElement>('[data-part="body"]')!;
    fakeScroll(body, 900, 300, 0);
    act(() => { fireEvent.scroll(body); });
    expect(document.querySelector('[data-part="scroll-hint"]')).toBeNull();
  });
});
