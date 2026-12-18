// Periscope: a drop-up typeahead.
//
// On a phone it is a sheet. The search field is at the bottom of the
// sheet, under the thumb, and the results stack upward from it: the best
// match is the row nearest the field. The list starts scrolled to the
// bottom and scrolls up for more; a ScrollHint chevron at the top edge
// shows while rows are hidden above. The keyboard comes up only when the
// user taps the field, and the sheet is then fitted above the keyboard.
//
// On desktop it is a modal with the field on top, focused, and the list
// running down from it.
//
// Either way it is an ARIA combobox: the focus stays in the field, Up and
// Down move the highlight the way the screen shows the list, Enter picks
// the highlighted row and Escape closes. No row is highlighted until the
// user types; then the first match is, and it is again each time the
// query changes.
//
// With `source` set, suggestions come from an async function instead of
// `items`: see async-source.ts. The drop-up then also shows a loading
// state and an error state with a Retry button.
import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { type AsyncFailure, type AsyncSource, useAsyncResults } from "./async-source";
import { CloseIcon, LoaderIcon } from "./icons";
import { step, type Stack } from "./keyboard";
import { filterItems, type MatchResult, wordPrefixMatch } from "./match";
import { ScrollHint } from "./ScrollHint";
import { useMedia } from "./use-media";
import { useVisibleBox } from "./visible-box";

export type PeriscopeLayout = "auto" | "sheet" | "modal";

export type RenderState = {
  /** The row is highlighted: Enter picks it. */
  active: boolean;
  /** What the user has typed. */
  query: string;
  /** Position in the result list; 0 is the best match. */
  index: number;
};

export interface PeriscopeProps<T> {
  open: boolean;
  onClose: () => void;
  /**
   * Everything that can be searched. Leave it out when `source` is set;
   * then it is only the default for `idleItems`.
   */
  items?: readonly T[];
  /**
   * Fetches suggestions instead of filtering `items`: given the trimmed
   * query and an AbortSignal, it returns a promise of the items to list,
   * best first. Called `debounceMs` after the last keystroke; the call is
   * aborted when the query changes, the dialog closes or `timeoutMs`
   * passes, and only the answer for the newest query is shown. `match`
   * is not applied to what it returns; `maxResults` is.
   */
  source?: AsyncSource<T>;
  /** With `source`: milliseconds to wait after a keystroke. Default 150. */
  debounceMs?: number;
  /** With `source`: milliseconds before a call is aborted and shown as failed. Default 10000; 0 for none. */
  timeoutMs?: number;
  /** With `source`: shown while a search runs. */
  loadingText?: ReactNode;
  /** With `source`: shown when a search fails, beside a Retry button. */
  errorText?: ReactNode | ((failure: AsyncFailure) => ReactNode);
  /** With `source`: the Retry button's text. */
  retryText?: ReactNode;
  /** A stable key for each item. */
  getKey: (item: T) => string;
  /** The item's text, for the default match and the screen reader status. */
  getLabel: (item: T) => string;
  /** Called with the item the user picks. */
  onSelect: (item: T) => void;
  /** The row's content. Default: the label. */
  renderItem?: (item: T, state: RenderState) => ReactNode;
  /**
   * Whether an item matches the query: true or false, or a score where
   * above 0 matches and higher comes first. Default: every word of the
   * query starts a word of the label.
   */
  match?: (item: T, query: string) => MatchResult;
  /** What to list before the user types. Default: `items`. With `source`, nothing is fetched until the user types. */
  idleItems?: readonly T[];
  /** The most rows to list. Default: all. */
  maxResults?: number;
  /** The dialog's title and accessible name. */
  title?: string;
  placeholder?: string;
  /** The field's accessible name. Default: the placeholder. */
  label?: string;
  /** Shown when the query matches nothing. */
  emptyText?: ReactNode;
  /**
   * `"auto"` (default) is a sheet below `modalQuery` and a modal at or
   * above it.
   */
  layout?: PeriscopeLayout;
  /** Media query for the modal layout under `"auto"`. */
  modalQuery?: string;
  /** Close after a pick. Default true. */
  closeOnSelect?: boolean;
  /** Drop the default look; keep only layout and behavior. */
  unstyled?: boolean;
  className?: string;
}

const TAB_STOPS = "a[href], button, input, select, textarea, summary, [tabindex]";

/** At the dialog's last Tab stop, Tab goes to its first; Shift+Tab the other way. */
function keepTabInside(e: ReactKeyboardEvent<HTMLElement>) {
  if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey) return;
  const stops = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(TAB_STOPS)).filter(
    (el) => el.tabIndex >= 0 && !el.hasAttribute("disabled"));
  if (!stops.length) return;
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (document.activeElement !== (e.shiftKey ? first : last)) return;
  e.preventDefault();
  (e.shiftKey ? last : first).focus();
}

const srOnly: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clip: "rect(0,0,0,0)",
  whiteSpace: "nowrap",
  border: 0,
};

export function Periscope<T>({
  open,
  onClose,
  items = [],
  source,
  debounceMs = 150,
  timeoutMs = 10000,
  loadingText = "Searching",
  errorText = (f: AsyncFailure) => (f.timedOut ? "The search took too long." : "The search failed."),
  retryText = "Retry",
  getKey,
  getLabel,
  onSelect,
  renderItem,
  match,
  idleItems,
  maxResults,
  title = "Search",
  placeholder = "Search",
  label,
  emptyText = "Nothing matches.",
  layout = "auto",
  modalQuery = "(min-width: 64rem)",
  closeOnSelect = true,
  unstyled = false,
  className,
}: PeriscopeProps<T>) {
  const wideScreen = useMedia(modalQuery);
  const sheet = layout === "sheet" || (layout === "auto" && !wideScreen);
  const stack: Stack = sheet ? "up" : "down";

  const [q, setQ] = useState("");
  // The highlighted row, as an index into `results`; -1 when none is.
  const [at, setAt] = useState(-1);
  const field = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const uid = useId();
  const listId = `${uid}-list`;
  const optionId = (i: number) => `${uid}-option-${i}`;
  const box = useVisibleBox(open && sheet);

  const typed = q.trim() !== "";
  const { results: remote, retry } = useAsyncResults(source, q, { enabled: open, debounceMs, timeoutMs });
  // An async answer counts only for the query now in the field.
  const current = source && typed && remote.query === q.trim() ? remote : undefined;
  const loading = !!source && typed && (!current || current.status === "loading");
  const failure = current?.status === "error" ? current.failure : undefined;
  const results = !typed
    ? filterItems(idleItems ?? items, "", () => true, maxResults)
    : source
      ? current?.status === "done" ? filterItems(current.items, "", () => true, maxResults) : []
      : filterItems(items, q, match ?? ((item, query) => wordPrefixMatch(getLabel(item), query)), maxResults);
  const active = at >= 0 && at < results.length ? at : -1;
  const activeId = active >= 0 ? optionId(active) : undefined;

  const close = () => {
    setQ("");
    setAt(-1);
    onClose();
  };
  const pick = (item: T) => {
    onSelect(item);
    if (closeOnSelect) close();
  };

  // Escape closes, wherever the focus is.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Closed from outside: start fresh next time.
  useEffect(() => {
    if (!open) {
      setQ("");
      setAt(-1);
    }
  }, [open]);

  // The modal focuses the field. The sheet does not: on a phone the
  // keyboard comes up only when the user taps the field.
  useEffect(() => {
    if (open && !sheet) field.current?.focus();
  }, [open, sheet]);

  // A new query shows its best match, which sits next to the field.
  // scrollTop 0 is the bottom of a column-reverse list and the top of a
  // normal one: the field's end either way.
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [q]);

  // The browser does not scroll an active descendant into view.
  useEffect(() => {
    if (active >= 0) document.getElementById(optionId(active))?.scrollIntoView?.({ block: "nearest" });
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const type = (v: string) => {
    setQ(v);
    setAt(v.trim() ? 0 : -1);
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.nativeEvent.isComposing) return;
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && results.length) {
      e.preventDefault();
      setAt(step(active, results.length, e.key, stack));
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      pick(results[active]);
    } else if (e.key === "Enter" && failure) {
      e.preventDefault();
      retry();
    }
  };

  // Changes with the query only, not when the highlight moves.
  const status = !typed
    ? ""
    : loading
      ? "Searching."
      : failure
        ? "The search failed. Enter tries again."
        : results.length
      ? `${results.length} ${results.length === 1 ? "result" : "results"}. Enter picks ${getLabel(results[0])}.`
      : "Nothing matches.";

  const keyboard = !!box?.keyboard;
  const direction = sheet ? "column-reverse" : "column";

  const input = (
    <div data-part="field">
      <input
        ref={field}
        type="text"
        role="combobox"
        aria-label={label ?? placeholder}
        aria-expanded={results.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        placeholder={placeholder}
        value={q}
        onChange={(e) => type(e.target.value)}
        onKeyDown={onKeyDown}
        // iOS zooms the page into a field whose text is under 16px.
        style={{ fontSize: "max(16px, var(--periscope-field-font-size, 16px))", width: "100%", boxSizing: "border-box" }}
      />
      <span role="status" style={srOnly}>{status}</span>
    </div>
  );

  return (
    <div
      data-periscope=""
      data-layout={sheet ? "sheet" : "modal"}
      data-keyboard={sheet ? (keyboard ? "up" : "down") : undefined}
      className={[unstyled ? "" : "periscope", className ?? ""].filter(Boolean).join(" ") || undefined}
      onClick={close}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: "var(--periscope-z, 50)",
        display: "flex",
        alignItems: sheet ? "flex-end" : "center",
        justifyContent: "center",
        ...(sheet && box ? { top: box.top, height: box.height, bottom: "auto" } : {}),
      }}
    >
      <div
        data-part="panel"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={keepTabInside}
        style={{
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          width: "100%",
          boxSizing: "border-box",
          maxHeight: keyboard ? "100%" : "min(85dvh, 100%)",
        }}
      >
        <div data-part="header" style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
          <span data-part="title" style={{ flex: 1 }}>{title}</span>
          <button type="button" data-part="close" aria-label="Close" onClick={close}>
            <CloseIcon />
          </button>
        </div>
        {!sheet && input}
        <div data-part="body-wrap" style={{ position: "relative", display: "flex", flexDirection: "column", minHeight: 0 }}>
          <div
            ref={body}
            data-part="body"
            style={{ minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", display: "flex", flexDirection: direction }}
          >
            {/* Hidden while empty: a listbox with no option is not one. */}
            <div
              id={listId}
              role="listbox"
              aria-label={title}
              data-part="list"
              hidden={results.length === 0}
              aria-busy={loading || undefined}
              style={{ display: results.length ? "flex" : "none", flexDirection: direction }}
            >
              {results.map((item, i) => (
                <div
                  key={getKey(item)}
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === active}
                  data-part="option"
                  data-active={i === active ? "" : undefined}
                  // Keep the focus (and the phone keyboard) in the field.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(item)}
                  // A finger scrolling the list is not pointing at a row.
                  onPointerMove={(e) => e.pointerType !== "touch" && i !== active && setAt(i)}
                  style={{ cursor: "pointer" }}
                >
                  {renderItem ? renderItem(item, { active: i === active, query: q, index: i }) : getLabel(item)}
                </div>
              ))}
            </div>
            {loading && (
              <div data-part="loading">
                <span data-part="loading-icon"><LoaderIcon /></span>
                {loadingText}
              </div>
            )}
            {failure && (
              <div data-part="error">
                <span data-part="error-text">{typeof errorText === "function" ? errorText(failure) : errorText}</span>
                <button
                  type="button"
                  data-part="retry"
                  // Keep the focus (and the phone keyboard) in the field.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={retry}
                >
                  {retryText}
                </button>
              </div>
            )}
            {typed && !loading && !failure && results.length === 0 && <div data-part="empty">{emptyText}</div>}
          </div>
          {sheet && <ScrollHint target={body} edge="top" />}
        </div>
        {sheet && <div data-part="foot" style={{ flexShrink: 0 }}>{input}</div>}
      </div>
    </div>
  );
}
