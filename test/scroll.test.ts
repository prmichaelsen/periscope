import { hiddenPast, hintShown } from "../src/scroll";

const box = (scrollTop: number, reversed = false) => ({ scrollTop, scrollHeight: 1000, clientHeight: 400, reversed });

describe("hiddenPast and hintShown: when the scroll hint shows", () => {
  it("shows nothing when the content fits", () => {
    const m = { scrollTop: 0, scrollHeight: 300, clientHeight: 400, reversed: false };
    expect(hiddenPast(m, "top")).toBe(0);
    expect(hintShown(m, "top")).toBe(false);
    expect(hintShown(m, "bottom")).toBe(false);
  });

  it("a normal box scrolled to the top hides content below only", () => {
    expect(hintShown(box(0), "top")).toBe(false);
    expect(hiddenPast(box(0), "bottom")).toBe(600);
  });

  it("a column-reverse box starts at the bottom (scrollTop 0) with rows hidden above", () => {
    expect(hiddenPast(box(0, true), "top")).toBe(600);
    expect(hintShown(box(0, true), "top")).toBe(true);
    expect(hintShown(box(0, true), "bottom")).toBe(false);
  });

  it("a column-reverse box scrolled to its top (scrollTop -range) hides nothing above", () => {
    expect(hiddenPast(box(-600, true), "top")).toBe(0);
    expect(hintShown(box(-600, true), "top")).toBe(false);
  });

  it("ignores sub-pixel leftovers", () => {
    expect(hintShown(box(-599, true), "top")).toBe(false);
    expect(hintShown(box(-590, true), "top")).toBe(true);
  });
});
