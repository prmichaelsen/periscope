export type ScrollEdge = "top" | "bottom";

export type ScrollMetrics = {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  /**
   * The box is `flex-direction: column-reverse`. Browsers then report
   * scrollTop as 0 at the bottom, running negative toward the top.
   */
  reversed: boolean;
};

/** Sub-pixel scroll positions are not content: under this, nothing is hidden. */
export const HINT_SLACK = 2;

/** Pixels of content hidden past `edge` of a scroll box. */
export function hiddenPast(m: ScrollMetrics, edge: ScrollEdge): number {
  const range = Math.max(0, m.scrollHeight - m.clientHeight);
  if (range === 0) return 0;
  const fromTop = Math.min(range, Math.max(0, m.reversed ? m.scrollTop + range : m.scrollTop));
  return edge === "top" ? fromTop : range - fromTop;
}

/** Whether a scroll hint shows: more than HINT_SLACK pixels hidden past the edge. */
export function hintShown(m: ScrollMetrics, edge: ScrollEdge): boolean {
  return hiddenPast(m, edge) > HINT_SLACK;
}

export function metricsOf(el: HTMLElement): ScrollMetrics {
  return {
    scrollTop: el.scrollTop,
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
    reversed: getComputedStyle(el).flexDirection === "column-reverse",
  };
}
