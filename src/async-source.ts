// Async suggestions for Periscope.
//
// A source is a function given the query and an AbortSignal that returns
// a promise of items. The hook below waits `debounceMs` after the last
// keystroke, calls the source, aborts the previous call whenever the
// query changes, the dialog closes or the request runs past `timeoutMs`,
// and drops any answer that is not for the newest query, so results for
// an older query never replace results for a newer one.
import { useCallback, useEffect, useRef, useState } from "react";

/** Fetches the items for a query. Abort the work when `signal` fires. */
export type AsyncSource<T> = (query: string, signal: AbortSignal) => Promise<readonly T[]>;

/** Why an async search failed. `timedOut` is true when it ran past `timeoutMs`. */
export type AsyncFailure = { error: unknown; timedOut: boolean };

export type AsyncResults<T> =
  | { status: "idle"; query: "" }
  | { status: "loading"; query: string }
  | { status: "done"; query: string; items: readonly T[] }
  | { status: "error"; query: string; failure: AsyncFailure };

const IDLE = { status: "idle", query: "" } as const;

export interface AsyncOptions {
  /** Off while the dialog is closed: no requests, and any in flight is aborted. */
  enabled: boolean;
  debounceMs: number;
  /** 0 or less: no timeout. */
  timeoutMs: number;
}

/**
 * Results of `source` for `query` (trimmed). An empty query, a closed
 * dialog or no source gives `idle` and makes no request. `retry` runs the
 * current query again at once.
 */
export function useAsyncResults<T>(
  source: AsyncSource<T> | undefined,
  query: string,
  { enabled, debounceMs, timeoutMs }: AsyncOptions,
): { results: AsyncResults<T>; retry: () => void } {
  const q = query.trim();
  const [results, setResults] = useState<AsyncResults<T>>(IDLE);
  const [attempt, setAttempt] = useState(0);
  // Bumped for every request; an answer counts only while its id is newest.
  const latest = useRef(0);
  // Read the source at call time, so a caller's inline function does not
  // restart the request on every render.
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const hasSource = !!source;
  // Retry skips the debounce.
  const immediate = useRef(false);

  useEffect(() => {
    const id = ++latest.current;
    if (!hasSource || !enabled || !q) {
      setResults((r) => (r.status === "idle" ? r : IDLE));
      return;
    }
    setResults((r) => (r.status === "loading" && r.query === q ? r : { status: "loading", query: q }));
    const ctrl = new AbortController();
    let timedOut = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const wait = immediate.current ? 0 : Math.max(0, debounceMs);
    immediate.current = false;
    const start = setTimeout(() => {
      if (timeoutMs > 0) {
        timeout = setTimeout(() => {
          timedOut = true;
          ctrl.abort();
        }, timeoutMs);
      }
      const settle = (next: AsyncResults<T>) => {
        clearTimeout(timeout);
        if (id === latest.current) setResults(next);
      };
      Promise.resolve()
        .then(() => sourceRef.current!(q, ctrl.signal))
        .then(
          (items) => {
            // An answer that arrives after the timeout is still too late.
            if (timedOut) settle({ status: "error", query: q, failure: { error: new Error("Timed out"), timedOut } });
            else settle({ status: "done", query: q, items: items ?? [] });
          },
          (error) => settle({ status: "error", query: q, failure: { error, timedOut } }),
        );
    }, wait);
    return () => {
      clearTimeout(start);
      clearTimeout(timeout);
      ctrl.abort();
    };
  }, [q, enabled, hasSource, attempt, debounceMs, timeoutMs]);

  const retry = useCallback(() => {
    immediate.current = true;
    setAttempt((n) => n + 1);
  }, []);

  return { results, retry };
}
