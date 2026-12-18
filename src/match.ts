/** Lower-case words of a string: runs of letters and digits. */
export function words(s: string): string[] {
  return s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/**
 * The default match: every word of the query is the start of some word
 * of the text. "set th" matches "Settings: theme"; "ings" does not.
 */
export function wordPrefixMatch(text: string, query: string): boolean {
  const hay = words(text);
  return words(query).every((t) => hay.some((w) => w.startsWith(t)));
}

/**
 * A caller's match function returns true or false, or a score: a number
 * above 0 matches, and higher scores come first.
 */
export type MatchResult = boolean | number;

/**
 * The items that match `query`, best first. Boolean results keep the
 * caller's order; scored results are sorted by score, highest first, and
 * ties keep the caller's order.
 */
export function filterItems<T>(
  items: readonly T[],
  query: string,
  match: (item: T, query: string) => MatchResult,
  limit?: number,
): T[] {
  const hits: { item: T; score: number; i: number }[] = [];
  items.forEach((item, i) => {
    const r = match(item, query);
    const score = r === true ? 1 : r === false ? 0 : r;
    if (score > 0) hits.push({ item, score, i });
  });
  hits.sort((a, b) => b.score - a.score || a.i - b.i);
  const out = hits.map((h) => h.item);
  return limit && limit > 0 ? out.slice(0, limit) : out;
}
