import { filterItems, wordPrefixMatch } from "../src/match";

describe("matching", () => {
  it("matches when every query word starts a word of the text", () => {
    expect(wordPrefixMatch("Settings: theme", "set th")).toBe(true);
    expect(wordPrefixMatch("Settings: theme", "ings")).toBe(false);
    expect(wordPrefixMatch("Café Olé", "cafe")).toBe(true);
  });

  it("sorts scored results highest first and keeps order on ties", () => {
    const items = ["a", "b", "c", "d"];
    const score: Record<string, number> = { a: 1, b: 3, c: 0, d: 3 };
    expect(filterItems(items, "q", (i) => score[i])).toEqual(["b", "d", "a"]);
  });

  it("keeps the caller's order for boolean matches and applies the limit", () => {
    expect(filterItems([1, 2, 3, 4, 5], "q", (n) => n % 2 === 1, 2)).toEqual([1, 3]);
  });
});
