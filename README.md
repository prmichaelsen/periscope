# Periscope

Periscope is a search-and-pick pattern for phones. The search field
sits at the bottom of a sheet, under the thumb. The results stack
upward from the field, so the best match is the row next to it. More
rows sit above; the user scrolls up to see them, and types to narrow
the list down.

[Try the demo](https://prmichaelsen.github.io/periscope/) on a phone
and on a desktop.

```
  +---------------------------+
  |            ^              |   scroll hint: more rows above
  |  row 5                    |
  |  row 4                    |   scroll up to see more
  |  row 3                    |
  |  row 2                    |
  |  row 1  <- best match     |   the best match is next to the field
  +---------------------------+
  | [ search field          ] |   the field is at the bottom
  +===========================+
  |        keyboard           |   comes up only when the field is tapped
  +---------------------------+
```

On a wide screen the same component is a centred modal with the field
on top and the list running down from it.

This repository has two parts. The first part of this README describes
the pattern, so that it can be built in any framework. The second part
documents `@prmichaelsen/periscope`, one implementation of the pattern
as a React component.

- [Why it works](#why-it-works)
- [When to use it](#when-to-use-it)
- [Anatomy](#anatomy)
- [Behavior rules](#behavior-rules)
- [Keyboard and accessibility](#keyboard-and-accessibility)
- [A skeleton in plain HTML](#a-skeleton-in-plain-html)
- [The React component](#the-react-component)
- [Screenshots](#screenshots)
- [Usage](#usage)

## Why it works

- **The field is where the thumb is.** A phone held in one hand
  reaches the bottom of the screen easily and the top with effort. A
  field at the bottom can be tapped without changing grip.
- **The best match is next to the field.** The row the user most
  likely wants is the row closest to what they typed. Their eyes stay
  on one spot, and their thumb has the shortest way to go.
- **The list rises, and more is above.** The list opens upward from
  the field and starts scrolled to the bottom. Rows that do not fit
  are above, and the user scrolls up to see them. A chevron at the top
  edge shows while rows are hidden there.
- **Typing zooms in.** Each word typed narrows the list. Whatever is
  typed, the best match stays in the same place, next to the field.
- **The keyboard waits for a tap.** Opening the sheet does not raise
  the keyboard, so the user first sees the list at full height and can
  pick from it without typing. Tapping the field raises the keyboard,
  and the sheet moves up to sit on top of it.

## When to use it

Use Periscope for a search or pick list on a phone, where the user
picks one item from many:

- a "go to" or command menu
- a picker over a list of people, places, files or projects
- a search whose results are picked, not read

On a wide screen with a mouse and keyboard, the thumb-reach argument
does not apply, so Periscope shows a modal with the field on top.

Use something else when:

- the list is short enough to show in full, without search (a plain
  menu or a set of buttons fits)
- the user reads the results in order, for example a feed or a log,
  where the first item belongs at the top
- the field is part of a form, next to other fields

## Anatomy

| Part        | What it is                                                  |
|-------------|-------------------------------------------------------------|
| scrim       | The dimmed page behind the sheet. A tap on it closes.       |
| sheet       | The panel. A bottom sheet on a phone, a modal when wide.    |
| header      | The title and a close button.                               |
| list        | The results, as a listbox of options.                       |
| scroll hint | A chevron at the top edge, shown while rows are above.      |
| field       | The search input, as a combobox. Last in the sheet.         |
| status      | A visually hidden live region that announces the results.   |
| empty text  | Shown in place of the list when nothing matches.            |

Top to bottom, the phone sheet is: header, list (best match at the
bottom), field. The wide-screen modal is: header, field, list (best
match at the top).

## Behavior rules

**Layout**

1. Below a width breakpoint the component is a bottom sheet; at or
   above it, a modal. This package uses `64rem` (1024px).
2. In the sheet, the field is the last element, and the list runs
   upward from it: the first result is the row nearest the field.
   The simplest way to build this is `flex-direction: column-reverse`
   on the list and on its scroll box. The DOM order stays best-first,
   which is also the order a screen reader reads.
3. The sheet is at most 85% of the screen height and shrinks to fit a
   short list.

**Scrolling**

4. The list opens scrolled to the field's end: the bottom in the
   sheet, the top in the modal. Each change to the query scrolls it
   back there, so the new best match is in view.
5. The scroll hint shows at the top edge of the sheet's list only
   while content is hidden above it (this package ignores the last
   2px, which is rounding, not content). A tap on the hint scrolls one
   page up. The hint updates on scroll, on resize and when the rows
   change.

**Typing and picking**

6. Before the user types, the list shows a starting set: all items,
   or a shorter set such as recent ones. No row is highlighted.
7. When the user types, the list filters, and the first match is
   highlighted. It is highlighted again each time the query changes.
8. The default match is: every word of the query starts some word of
   the item's label, ignoring case and accents. "set th" matches
   "Settings: theme"; "ings" does not.
9. A tap or click on a row picks it. Picking closes the sheet by
   default.
10. Pressing a row does not take the focus from the field, so the
    phone keyboard stays up. (In the browser: prevent the default of
    `mousedown` on rows.)
11. A mouse moving over a row highlights it. A finger scrolling the
    list does not.

**The phone keyboard**

12. Opening the sheet does not focus the field, so the keyboard does
    not come up. The modal focuses its field on open.
13. When the keyboard is up, the sheet is fitted to the part of the
    screen the keyboard does not cover. On iOS the keyboard does not
    shrink the layout viewport, so a sheet fixed to the bottom would
    end up under it; fit the sheet to `window.visualViewport`
    instead: its top is `offsetTop` and its height is `height`. Do not
    cut it to `window.innerHeight`. While the keyboard is up, Safari
    pans the visual viewport down by about the keyboard's height and
    can report `innerHeight` as the visual height, so the cut takes the
    keyboard off twice and leaves a sheet only as tall as its header,
    with no room for results. Treat a covered strip of 150px or more
    as a keyboard, and ignore pinch zoom, which also shrinks the visual
    viewport. Measure
    again on the visual viewport's resize and scroll, on the window's
    resize and scroll, and up to a second after the field takes focus:
    Safari reports the final size late. While the sheet is open, pin
    the page behind it (`position: fixed` on the body at its scroll
    offset, put back on close). `overflow: hidden` alone does not stop
    iOS from scrolling a long page when the field takes focus, and that
    scroll leaves the sheet floating above the keyboard with the page
    showing through below it.
14. The field's text is at least 16px. iOS zooms the page into a field
    whose text is smaller.

**Closing**

15. Escape closes, wherever the focus is in the sheet. A tap on the
    scrim closes. The close button is always visible.
16. Closing clears the query, so the next open starts fresh.

## Keyboard and accessibility

The pattern is the
[WAI-ARIA combobox with a listbox popup](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/),
inside a modal dialog.

| Element      | Role and attributes                                        |
|--------------|------------------------------------------------------------|
| sheet        | `role="dialog"`, `aria-modal="true"`, `aria-label`         |
| field        | `role="combobox"`, `aria-controls` (the listbox),          |
|              | `aria-expanded`, `aria-autocomplete="list"`,               |
|              | `aria-activedescendant` (the highlighted option)           |
| list         | `role="listbox"`; hidden while it has no options           |
| row          | `role="option"`, `aria-selected` on the highlighted row    |
| status       | `role="status"`, visually hidden                           |
| scroll hint  | `aria-hidden="true"`                                       |

| Key             | Does                                                  |
|-----------------|-------------------------------------------------------|
| Up and Down     | Move the highlight, in the direction the screen shows |
| Enter           | Pick the highlighted row                              |
| Escape          | Close                                                 |
| Tab, Shift+Tab  | Move between the field and the close button; focus    |
|                 | does not leave the dialog                             |

- **The focus stays in the field.** The highlight moves through
  `aria-activedescendant`, not by moving focus, so the user can keep
  typing at any time.
- **The arrows follow the screen.** In the modal the next match is
  below, so Down moves to it. In the sheet the next match is above,
  so Up moves to it. The highlight wraps at both ends. With nothing
  highlighted, the key toward the next match highlights the first
  match, and the other key the last.
- **The status announces results, not movement.** When the query
  changes, the live region says how many results there are and which
  one Enter would pick, for example "3 results. Enter picks
  Settings.". It stays quiet while the highlight moves, because the
  screen reader already reads the active option.
- **The scroll hint is hidden from screen readers.** A screen reader
  reaches the rows above by swiping; announcing the hint adds noise.
- **Tap targets are at least 44 by 44 pixels.** Rows are at least 44px
  high.
- **The browser does not scroll an active descendant into view.**
  When the highlight moves to a row that is scrolled out of sight,
  scroll it into view yourself (`scrollIntoView({ block: "nearest" })`).

## A skeleton in plain HTML

The phone sheet, just after the user typed "set": the best match is
highlighted. The script that
filters, moves the highlight and fits the sheet above the keyboard is
left out; the rules above describe it.

```html
<div class="scrim">
  <div class="sheet" role="dialog" aria-modal="true" aria-label="Go to">
    <header>
      <span>Go to</span>
      <button type="button" aria-label="Close"><!-- an SVG icon --></button>
    </header>
    <div class="list-wrap">
      <!-- column-reverse: scrollTop 0 is the bottom -->
      <div class="scroll-box">
        <div class="list" id="go-list" role="listbox" aria-label="Go to">
          <div role="option" id="go-0" aria-selected="true">Settings</div>
          <div role="option" id="go-1" aria-selected="false">Settings: theme</div>
          <div role="option" id="go-2" aria-selected="false">Setup guide</div>
        </div>
      </div>
      <button class="scroll-hint" aria-hidden="true" tabindex="-1"></button>
    </div>
    <input type="text" role="combobox" aria-label="Go to"
           aria-controls="go-list" aria-expanded="true"
           aria-autocomplete="list" aria-activedescendant="go-0"
           autocomplete="off" enterkeyhint="go">
    <span role="status" class="visually-hidden">3 results. Enter picks Settings.</span>
  </div>
</div>
```

```css
.scrim  { position: fixed; inset: 0; display: flex; align-items: flex-end; }
.sheet  { display: flex; flex-direction: column; width: 100%;
          max-height: min(85dvh, 100%); overflow: hidden; }
.list-wrap  { position: relative; display: flex; flex-direction: column;
              min-height: 0; }
.scroll-box { display: flex; flex-direction: column-reverse;
              overflow-y: auto; overscroll-behavior: contain; min-height: 0; }
.list   { display: flex; flex-direction: column-reverse; }
[role="option"] { min-height: 44px; }
input   { font-size: 16px; }
.scroll-hint { position: absolute; top: 0; left: 0; right: 0; }
```

## The React component

`@prmichaelsen/periscope` builds the pattern as a React component, in
TypeScript, with no dependencies beyond React 18 or later.

### Install

```sh
npm install @prmichaelsen/periscope
```

### Example

```tsx
import { useState } from "react";
import { Periscope } from "@prmichaelsen/periscope";
import "@prmichaelsen/periscope/styles.css";

type Page = { id: string; label: string; href: string };

function GoTo({ pages }: { pages: Page[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Go to</button>
      <Periscope<Page>
        open={open}
        onClose={() => setOpen(false)}
        title="Go to"
        placeholder="Go to a page"
        items={pages}
        getKey={(p) => p.id}
        getLabel={(p) => p.label}
        onSelect={(p) => { window.location.href = p.href; }}
      />
    </>
  );
}
```

The component renders nothing while `open` is false. It picks the
sheet or the modal from the screen width, unless `layout` says which.

### Props

| Prop            | Type                                   | Default                |
|-----------------|----------------------------------------|------------------------|
| `open`          | `boolean`                              | required               |
| `onClose`       | `() => void`                           | required               |
| `items`         | `readonly T[]`                         | required without `source` |
| `source`        | `(query, signal) => Promise<readonly T[]>` | none (sync `items`) |
| `debounceMs`    | `number`                               | `150`                  |
| `timeoutMs`     | `number` (0: none)                     | `10000`                |
| `loadingText`   | `ReactNode`                            | `"Searching"`          |
| `errorText`     | `ReactNode \| (failure) => ReactNode`  | `"The search failed."`, or `"The search took too long."` on a timeout |
| `retryText`     | `ReactNode`                            | `"Retry"`              |
| `getKey`        | `(item: T) => string`                  | required               |
| `getLabel`      | `(item: T) => string`                  | required               |
| `onSelect`      | `(item: T) => void`                    | required               |
| `renderItem`    | `(item: T, state) => ReactNode`        | the label              |
| `match`         | `(item: T, query: string) => boolean \| number` | word-prefix match on the label |
| `idleItems`     | `readonly T[]`                         | `items`                |
| `maxResults`    | `number`                               | all                    |
| `title`         | `string`                               | `"Search"`             |
| `placeholder`   | `string`                               | `"Search"`             |
| `label`         | `string`                               | the placeholder        |
| `emptyText`     | `ReactNode`                            | `"Nothing matches."`   |
| `layout`        | `"auto" \| "sheet" \| "modal"`         | `"auto"`               |
| `modalQuery`    | `string` (a media query)               | `"(min-width: 64rem)"` |
| `closeOnSelect` | `boolean`                              | `true`                 |
| `unstyled`      | `boolean`                              | `false`                |
| `className`     | `string`                               | none                   |

- `renderItem` gets `{ active, query, index }`: whether the row is
  highlighted, what the user typed, and the row's place in the
  results (0 is the best match).
- `match` returns `true` or `false`, or a score. A score above 0
  matches, and higher scores are listed first. Ties keep the order of
  `items`.
- `idleItems` is the starting set shown before the user types, for
  example recent pages.

### Async suggestions

Pass `source` instead of `items` when the suggestions come from a
server. Periscope calls it with the trimmed query and an
`AbortSignal`, and lists what its promise returns, in that order:

```tsx
<Periscope
  open={open}
  onClose={() => setOpen(false)}
  source={(query, signal) =>
    fetch(`/api/cities?q=${encodeURIComponent(query)}`, { signal }).then((r) => r.json())}
  getKey={(c) => c.id}
  getLabel={(c) => c.name}
  onSelect={goTo}
/>
```

- **Periscope waits `debounceMs` (150ms) after the last keystroke**
  before it calls `source`. A change that trims to the same query
  makes no new call.
- **Periscope aborts a call** when the query changes, when the field
  is cleared, when the dialog closes and when `timeoutMs` (10 s)
  passes. Pass the signal on to `fetch` so the request stops too.
- **Only the newest query's answer is shown.** An answer for an older
  query is dropped, even when it arrives last.
- **The drop-up shows a loading row** from the keystroke until the
  answer, and no options meanwhile, so Enter cannot pick a row from
  an older query.
- **An answer with nothing in it shows `emptyText`.**
- **A failed call shows `errorText` and a Retry button.** Enter in
  the field also retries. The close button and Escape work in every
  state.
- `match` is not applied to what `source` returns; `maxResults` is.
  Before the user types, Periscope fetches nothing and lists
  `idleItems`, if given.

The list API without `source` works as before. The hook behind this,
`useAsyncResults`, is exported for use in other components.

The package also exports the pieces it is built from: `ScrollHint`
and `useScrollHint` for any scroll box, `useVisibleBox` for fitting a
sheet above the phone keyboard, `step` (the arrow-key rule),
`wordPrefixMatch` and `filterItems`.

### Styling

`styles.css` gives a default look, light and dark. Every color, size
and radius in it is a CSS variable on `.periscope`, so a theme is a
set of variables:

```css
.periscope {
  --periscope-bg: #fff8ee;
  --periscope-fg: #3a2a18;
  --periscope-active-bg: #f7d9ad;
  --periscope-accent: #c56a00;
  --periscope-radius: 24px;
  --periscope-font: Georgia, serif;
}
```

The full list is at the top of
[`src/styles.css`](src/styles.css). Pass `className` to theme one
instance and not the others.

With `unstyled`, the default look is dropped. The component keeps
only the inline styles that the layout and the behavior need (the
fixed scrim, the column-reverse list, the scroll box, the 16px field).
Every part has a `data-part` attribute to style it by: `panel`,
`header`, `title`, `close`, `field`, `body`, `list`, `option`,
`empty`, `loading`, `loading-icon`, `error`, `error-text`, `retry`,
`foot`, `scroll-hint`, `scroll-hint-chevron` and
`scroll-hint-icon`. The highlighted option has `data-active`. The
root has `data-periscope`, `data-layout` (`sheet` or `modal`) and, in
the sheet, `data-keyboard` (`up` or `down`).

### Tests

```sh
pnpm install
pnpm test
```

The tests cover the keyboard model (the arrows follow the screen and
wrap), the upward stacking (the field after the list, best match
first, column-reverse), the scroll hint (shown while rows are hidden
above, gone at the top, never in the modal), the matching rules, and
the sheet on the keyboard: with a smaller visual viewport at 390x844,
the sheet's bottom edge is the visual viewport's bottom, and the page
behind is pinned while the sheet is open and put back on close.

A browser check runs the same keyboard case on the built demo, in
WebKit and Chromium (a browser that does not launch is skipped). It
needs Python with Playwright:

```sh
pnpm demo:build
python test/e2e/keyboard_gap.py --shots /tmp/periscope-shots
python test/e2e/keyboard_pan.py --shots /tmp/periscope-shots
```

`keyboard_pan.py` fakes the keyboard the way iPhone Safari reports it:
the visual viewport 495px tall and panned down by 349px, with
`innerHeight` reporting 495. In the "Go to" picker and the country
picker it checks that the field's bottom edge is at the visual
viewport's bottom, that at least one result row is fully visible above
the field, and that "united st" shows United States.

Neither can raise a real iOS keyboard; check on an iPhone too.

The async tests (`test/async.test.tsx`) cover the debounce, the
aborts, answers that arrive out of order, the loading, empty and
error states, Retry, and the list API without `source`. A second
browser check opens the demo's "Search a server" at 390x844, 320x700,
1440x900, 3440x1440 and 1080x1920 and shows each state:

```sh
python test/e2e/async_states.py --shots /tmp/periscope-shots
```

## Screenshots

<table>
  <tr>
    <td align="center"><img src="screenshots/reflect.png" width="260" alt="A Go to sheet on a phone: a list of pages above a search field at the bottom"><br>Reflect</td>
    <td align="center"><img src="screenshots/demo-phone-scroll-hint.png" width="260" alt="A country list rising from a search field at the bottom, with a chevron at the top showing more rows above"><br>Demo</td>
    <td align="center"><img src="screenshots/demo-phone-typed.png" width="260" alt="The query set, with Settings: theme highlighted above the field"><br>Demo</td>
  </tr>
</table>

<table>
  <tr>
    <td align="center"><img src="screenshots/periscope-async-loading-390x844.png" width="260" alt="Server search sheet with a spinner and Searching above the field"><br>Async: loading</td>
    <td align="center"><img src="screenshots/periscope-async-empty-390x844.png" width="260" alt="Server search sheet showing Nothing matches above the field"><br>Async: empty</td>
    <td align="center"><img src="screenshots/periscope-async-error-390x844.png" width="260" alt="Server search sheet showing The search failed and a Retry button"><br>Async: error</td>
  </tr>
</table>

<img src="screenshots/demo-desktop.png" width="720" alt="On a desktop: a modal with the field on top and the list running down">

Demo, desktop

## Usage

Apps that use the Periscope pattern:

<a href="https://reflecttech.ai"><img src="assets/reflect-icon.png" width="64" height="64" alt="Reflect"></a>

- [Reflect](https://reflecttech.ai)

## License

MIT
