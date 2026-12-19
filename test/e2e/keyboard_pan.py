"""Browser check: with the keyboard up, the sheet keeps its full height.

iPhone Safari with the bottom address bar (2026-12-19): when the field in
the sheet takes focus, the keyboard pans the visual viewport down by about
its own height, and Safari can report window.innerHeight as the visual
height. A sheet fitted to the visual viewport cut to innerHeight lost the
keyboard's height twice: it shrank to its header at the top of the screen
and no result row could show.

This check serves demo-dist/ (run `pnpm demo:build` first) at 390x844,
opens the "Go to" picker and the country picker, focuses the field and
fakes that keyboard: visual viewport 495px tall, panned down by 349px,
innerHeight 495. It then checks, in each picker:

- the field's bottom edge is at the visual viewport's bottom (within the
  panel's own bottom padding),
- at least one result row is fully visible between the visual viewport's
  top and the field,
- the field's font size is 16px or more,
- for the country picker, "united st" shows United States.

A real iOS keyboard cannot be raised in a headless browser, so this checks
the geometry the package controls, not Safari itself. WebKit is tried
first (set WEBKIT_EXECUTABLE to a launcher if the host lacks its
libraries) and skipped if it does not launch.

Usage (Python with playwright installed; Pillow for --shots):
    python test/e2e/keyboard_pan.py [--shots DIR]
Exit code 0 when every check passes in every browser that launched.
"""
import argparse
import functools
import http.server
import os
import pathlib
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
DIST = ROOT / "demo-dist"
W, H = 390, 844
KEYBOARD = 349  # keyboard plus its accessory bar
VISIBLE = H - KEYBOARD
PAD = 24  # most the panel may leave between the field and its bottom edge

FAKE_KEYBOARD = """
(() => {
  const real = window.visualViewport;
  if (!real) return;
  const kb = { up: false, height: 0, pan: 0 };
  const fake = new EventTarget();
  for (const k of ["width", "offsetLeft", "pageLeft", "scale"]) {
    Object.defineProperty(fake, k, { get: () => real[k] });
  }
  Object.defineProperty(fake, "height", { get: () => (kb.up ? kb.height : real.height) });
  Object.defineProperty(fake, "offsetTop", { get: () => (kb.up ? kb.pan : real.offsetTop) });
  Object.defineProperty(fake, "pageTop", { get: () => window.scrollY + fake.offsetTop });
  for (const t of ["resize", "scroll"]) real.addEventListener(t, () => fake.dispatchEvent(new Event(t)));
  Object.defineProperty(window, "visualViewport", { configurable: true, get: () => fake });
  const inner = Object.getOwnPropertyDescriptor(Window.prototype, "innerHeight")
    || Object.getOwnPropertyDescriptor(window, "innerHeight");
  const realInner = () => (inner && inner.get ? inner.get.call(window) : document.documentElement.clientHeight);
  // What Safari reports while the keyboard is up: innerHeight is the visual height.
  Object.defineProperty(window, "innerHeight", { configurable: true, get: () => (kb.up ? kb.height : realInner()) });
  window.__keyboard = (up, height = 0, pan = 0) => {
    Object.assign(kb, { up, height, pan });
    fake.dispatchEvent(new Event("resize"));
  };
})();
"""

GEOMETRY = """() => {
  const vv = window.visualViewport;
  const top = vv.offsetTop, bottom = vv.offsetTop + vv.height;
  const root = document.querySelector('[data-periscope]');
  const input = root.querySelector('input');
  const field = input.getBoundingClientRect();
  const body = root.querySelector('[data-part="body"]');
  const clip = body ? body.getBoundingClientRect() : { top, bottom };
  const rows = [...root.querySelectorAll('[role="option"]')].map((o) => {
    const r = o.getBoundingClientRect();
    return { text: o.textContent.trim(), top: r.top, bottom: r.bottom };
  });
  const visible = rows.filter((r) => r.top >= Math.max(top, clip.top) - 0.5
    && r.bottom <= Math.min(field.top, clip.bottom) + 0.5 && r.bottom > r.top);
  return { vvTop: top, vvBottom: bottom, fieldTop: field.top, fieldBottom: field.bottom,
           keyboard: root.dataset.keyboard, fontSize: parseFloat(getComputedStyle(input).fontSize),
           rows: rows.length, visible: visible.map((r) => r.text) };
}"""


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    handler = functools.partial(Quiet, directory=str(DIST))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def phone_shot(page, path):
    """What the phone shows: the visual viewport on top, the keyboard below."""
    from PIL import Image, ImageDraw

    tmp = path.with_suffix(".part.png")
    page.screenshot(path=str(tmp), clip={"x": 0, "y": KEYBOARD, "width": W, "height": VISIBLE}, scale="css")
    img = Image.new("RGB", (W, H), (58, 58, 60))
    img.paste(Image.open(tmp), (0, 0))
    d = ImageDraw.Draw(img)
    d.text((W // 2 - 70, VISIBLE + KEYBOARD // 2 - 6), "keyboard (simulated)", fill=(235, 235, 235))
    img.save(path)
    tmp.unlink()


def picker(page, opener, query, want, name, shots, browser):
    failures = []
    page.click(opener)
    page.wait_for_selector("[data-periscope] input")
    page.click("[data-periscope] input")
    page.evaluate(f"window.__keyboard(true, {VISIBLE}, {KEYBOARD})")
    if query:
        page.keyboard.type(query)
    page.wait_for_timeout(1200)
    g = page.evaluate(GEOMETRY)
    print(f"{browser} {name}: {g}")
    if g["keyboard"] != "up":
        failures.append(f"data-keyboard is {g['keyboard']!r}, expected 'up'")
    if not (g["vvBottom"] - PAD <= g["fieldBottom"] <= g["vvBottom"] + 0.5):
        failures.append(f"field bottom {g['fieldBottom']} is not at the visual viewport bottom {g['vvBottom']}")
    if not g["visible"]:
        failures.append(f"no result row is visible above the field ({g['rows']} rows rendered)")
    if want and not any(want in t for t in g["visible"]):
        failures.append(f"{want!r} is not among the visible rows {g['visible']}")
    if g["fontSize"] < 16:
        failures.append(f"the field's font size is {g['fontSize']}px, under 16px")
    if shots:
        phone_shot(page, shots / f"{browser}-{name}-keyboard-up.png")
    page.evaluate("window.__keyboard(false)")
    page.click('[data-periscope] [data-part="close"]')
    page.wait_for_timeout(200)
    return [f"{browser} {name}: {f}" for f in failures]


def check(browser_type, url, shots):
    try:
        kw = {}
        if browser_type.name == "webkit" and os.environ.get("WEBKIT_EXECUTABLE"):
            kw["executable_path"] = os.environ["WEBKIT_EXECUTABLE"]
        browser = browser_type.launch(**kw)
        ctx = browser.new_context(viewport={"width": W, "height": H}, has_touch=True,
                                  is_mobile=browser_type.name == "chromium", color_scheme="dark")
        page = ctx.new_page()
        page.add_init_script(FAKE_KEYBOARD)
        page.goto(url)
    except Exception as e:  # WebKit needs system libraries some hosts lack
        print(f"{browser_type.name}: skipped, it did not launch ({str(e).splitlines()[0]})")
        return None
    page.wait_for_selector("button.big")
    failures = []
    failures += picker(page, "button.big:not(.secondary)", "", None, "go-to", shots, browser_type.name)
    failures += picker(page, "button.big.secondary >> nth=0", "united st", "United States",
                       "country", shots, browser_type.name)
    browser.close()
    return failures


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--shots", type=pathlib.Path)
    args = ap.parse_args()
    if not (DIST / "index.html").exists():
        sys.exit("demo-dist/ is missing: run `pnpm demo:build` first")
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    srv = serve()
    url = f"http://127.0.0.1:{srv.server_address[1]}/index.html"
    failures = []
    ran = 0
    with sync_playwright() as p:
        for bt in (p.webkit, p.chromium):
            result = check(bt, url, args.shots)
            if result is not None:
                ran += 1
                failures += result
    if not ran:
        failures.append("no browser launched")
    srv.shutdown()
    for f in failures:
        print("FAIL", f)
    print("ok" if not failures else f"{len(failures)} failure(s)")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
