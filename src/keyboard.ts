/**
 * Which way the list runs from the field.
 *
 * - `"up"`: the sheet. The field is at the bottom and the first match is
 *   the row nearest it, so the list grows upward.
 * - `"down"`: the modal. The field is on top and the list runs down.
 */
export type Stack = "up" | "down";

export type ArrowKey = "ArrowUp" | "ArrowDown";

/**
 * The row the highlight moves to when the user presses an arrow key.
 *
 * The step follows the screen: in a `"down"` list, Down is the next
 * match; in an `"up"` list the next match is above, so Up is. The
 * highlight wraps at both ends. With no row highlighted (`at` is -1), the
 * key that means "next" picks the first match and the other key picks
 * the last. Returns -1 when the list is empty.
 */
export function step(at: number, count: number, key: ArrowKey, stack: Stack): number {
  if (count <= 0) return -1;
  const next = (key === "ArrowDown") === (stack === "down");
  if (at < 0 || at >= count) return next ? 0 : count - 1;
  return (at + (next ? 1 : -1) + count) % count;
}
