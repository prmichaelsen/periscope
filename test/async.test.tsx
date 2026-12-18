import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Periscope, type AsyncSource } from "../src";

const FRUIT = ["Apple", "Apricot", "Avocado", "Banana", "Blueberry", "Cherry"];

type Call = { query: string; signal: AbortSignal; resolve: (v: string[]) => void; reject: (e: unknown) => void };

/** A source whose calls the test answers by hand, in any order. */
function manualSource() {
  const calls: Call[] = [];
  const source = vi.fn<AsyncSource<string>>((query, signal) =>
    new Promise<string[]>((resolve, reject) => calls.push({ query, signal, resolve, reject })));
  return { source, calls };
}

function setup(extra: Partial<Parameters<typeof Periscope<string>>[0]> & { source?: AsyncSource<string> }, layout: "sheet" | "modal" = "sheet") {
  const onSelect = vi.fn();
  const onClose = vi.fn();
  const props = {
    onClose,
    onSelect,
    getKey: (f: string) => f,
    getLabel: (f: string) => f,
    title: "Fruit",
    placeholder: "Find a fruit",
    layout,
    ...extra,
  };
  const view = render(<Periscope open {...props} />);
  const field = screen.getByRole("combobox");
  const options = () => screen.queryAllByRole("option").map((o) => o.textContent);
  const part = (name: string) => document.querySelector<HTMLElement>(`[data-part="${name}"]`);
  const status = () => screen.getByRole("status").textContent;
  const reopen = (open: boolean) => view.rerender(<Periscope open={open} {...props} />);
  return { field, options, part, status, onSelect, reopen };
}

const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const key = (field: HTMLElement, k: string) => fireEvent.keyDown(field, { key: k });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const flush = () => act(() => vi.advanceTimersByTimeAsync(0));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("debounce", () => {
  it("calls the source once, 150ms after the last keystroke, with the trimmed query", async () => {
    const { source } = manualSource();
    const { field } = setup({ source });
    type(field, "a");
    await wait(100);
    type(field, "ap");
    await wait(100);
    type(field, " app ");
    await wait(149);
    expect(source).not.toHaveBeenCalled();
    await wait(1);
    expect(source).toHaveBeenCalledTimes(1);
    expect(source.mock.calls[0][0]).toBe("app");
    // A trailing space is the same query: no new call.
    type(field, " app  ");
    await wait(1000);
    expect(source).toHaveBeenCalledTimes(1);
  });

  it("takes its delay from debounceMs", async () => {
    const { source } = manualSource();
    const { field } = setup({ source, debounceMs: 400 });
    type(field, "ap");
    await wait(399);
    expect(source).not.toHaveBeenCalled();
    await wait(1);
    expect(source).toHaveBeenCalledTimes(1);
  });

  it("fetches nothing before the user types, and lists idleItems", async () => {
    const { source } = manualSource();
    const { options, part } = setup({ source, idleItems: ["Cherry"] });
    await wait(1000);
    expect(source).not.toHaveBeenCalled();
    expect(options()).toEqual(["Cherry"]);
    expect(part("loading")).toBeNull();
  });
});

describe("cancellation", () => {
  it("aborts the previous call when the query changes", async () => {
    const { source, calls } = manualSource();
    const { field } = setup({ source });
    type(field, "ap");
    await wait(150);
    type(field, "app");
    expect(calls[0].signal.aborted).toBe(true);
    await wait(150);
    expect(calls[1].signal.aborted).toBe(false);
  });

  it("aborts the call in flight when the dialog closes, and when the field is cleared", async () => {
    const { source, calls } = manualSource();
    const { field, reopen } = setup({ source });
    type(field, "ap");
    await wait(150);
    type(field, "");
    expect(calls[0].signal.aborted).toBe(true);
    type(field, "ch");
    await wait(150);
    reopen(false);
    expect(calls[1].signal.aborted).toBe(true);
  });

  it("aborts and reports a call that runs past timeoutMs", async () => {
    const { source, calls } = manualSource();
    const { field, part } = setup({ source, timeoutMs: 1000 });
    type(field, "ap");
    await wait(150);
    await wait(1000);
    expect(calls[0].signal.aborted).toBe(true);
    // A source that honors the signal rejects; this one never answers.
    calls[0].reject(new DOMException("Aborted", "AbortError"));
    await flush();
    expect(part("error")?.textContent).toContain("The search took too long.");
  });
});

describe("out-of-order answers", () => {
  it("never shows an older query's answer over a newer one", async () => {
    const { source, calls } = manualSource();
    const { field, options } = setup({ source });
    type(field, "a");
    await wait(150);
    type(field, "ch");
    await wait(150);
    // The newer call answers first, then the older one, which ignored its signal.
    calls[1].resolve(["Cherry"]);
    await flush();
    expect(options()).toEqual(["Cherry"]);
    calls[0].resolve(["Apple", "Apricot"]);
    await flush();
    expect(options()).toEqual(["Cherry"]);
  });

  it("does not show an answer that arrives after the query changed", async () => {
    const { source, calls } = manualSource();
    const { field, options, part } = setup({ source });
    type(field, "a");
    await wait(150);
    type(field, "ch");
    calls[0].resolve(["Apple"]);
    await flush();
    expect(options()).toEqual([]);
    expect(part("loading")).not.toBeNull();
  });
});

describe("loading, empty and error states", () => {
  it("shows the loading state from the keystroke until the answer, with no options", async () => {
    const { source, calls } = manualSource();
    const { field, options, part, status } = setup({ source, idleItems: ["Cherry"] });
    type(field, "ap");
    expect(part("loading")?.textContent).toBe("Searching");
    expect(options()).toEqual([]);
    expect(status()).toBe("Searching.");
    await wait(150);
    expect(part("loading")).not.toBeNull();
    key(field, "Enter");
    calls[0].resolve(["Apple", "Apricot"]);
    await flush();
    expect(part("loading")).toBeNull();
    expect(options()).toEqual(["Apple", "Apricot"]);
    expect(status()).toBe("2 results. Enter picks Apple.");
  });

  it("shows emptyText when the source answers with nothing", async () => {
    const { source, calls } = manualSource();
    const { field, part } = setup({ source, emptyText: "No fruit." });
    type(field, "zz");
    expect(part("empty")).toBeNull();
    await wait(150);
    calls[0].resolve([]);
    await flush();
    expect(part("loading")).toBeNull();
    expect(part("empty")?.textContent).toBe("No fruit.");
  });

  it("shows the error with a Retry button that runs the query again", async () => {
    const { source, calls } = manualSource();
    const { field, part, options, status } = setup({ source });
    type(field, "ap");
    await wait(150);
    calls[0].reject(new Error("503"));
    await flush();
    expect(part("error-text")?.textContent).toBe("The search failed.");
    expect(part("empty")).toBeNull();
    expect(status()).toBe("The search failed. Enter tries again.");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await flush();
    expect(calls).toHaveLength(2);
    expect(calls[1].query).toBe("ap");
    expect(part("loading")).not.toBeNull();
    calls[1].resolve(["Apple"]);
    await flush();
    expect(part("error")).toBeNull();
    expect(options()).toEqual(["Apple"]);
  });

  it("retries on Enter after a failure, and takes errorText as a function", async () => {
    const { source, calls } = manualSource();
    const { field, part } = setup({ source, errorText: (f) => `Failed: ${String((f.error as Error).message)}` });
    type(field, "ap");
    await wait(150);
    calls[0].reject(new Error("offline"));
    await flush();
    expect(part("error-text")?.textContent).toBe("Failed: offline");
    key(field, "Enter");
    await flush();
    expect(calls).toHaveLength(2);
  });

  it("keeps the close button working while a search runs", async () => {
    const { source, calls } = manualSource();
    const onClose = vi.fn();
    const view = render(
      <Periscope open onClose={onClose} onSelect={() => {}} source={source} getKey={(f) => f} getLabel={(f) => f} layout="sheet" />,
    );
    type(view.getByRole("combobox"), "ap");
    await wait(150);
    fireEvent.click(view.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
    expect(calls[0].signal.aborted).toBe(true);
  });
});

describe("keyboard on async results", () => {
  it("highlights the first answer and picks with Enter, in the sheet and the modal", async () => {
    for (const layout of ["sheet", "modal"] as const) {
      const { source, calls } = manualSource();
      const { field, onSelect } = setup({ source }, layout);
      type(field, "a");
      await wait(150);
      calls[0].resolve(["Apple", "Apricot", "Avocado"]);
      await flush();
      key(field, layout === "sheet" ? "ArrowUp" : "ArrowDown");
      key(field, "Enter");
      expect(onSelect).toHaveBeenCalledWith("Apricot");
      cleanup();
    }
  });

  it("applies maxResults to the answer and not match", async () => {
    const { source, calls } = manualSource();
    const { field, options } = setup({ source, maxResults: 2, match: () => false });
    type(field, "a");
    await wait(150);
    calls[0].resolve(["Apple", "Apricot", "Avocado"]);
    await flush();
    expect(options()).toEqual(["Apple", "Apricot"]);
  });
});

describe("the sync list API", () => {
  it("filters items at once, with no loading state and no debounce", () => {
    const { field, options, part } = setup({ items: FRUIT });
    type(field, "b");
    expect(options()).toEqual(["Banana", "Blueberry"]);
    expect(part("loading")).toBeNull();
    type(field, "zz");
    expect(part("empty")?.textContent).toBe("Nothing matches.");
  });
});
