"""Browser check: the Periscope sheet sits directly on the phone keyboard.

Builds nothing; serves demo-dist/ (run `pnpm demo:build` first) and opens
it at 390x844 in WebKit and Chromium. The page is scrolled to its foot,
the sheet is opened from the thumb bar, the field is tapped and a
keyboard is simulated by shrinking the visual viewport. The check: the
sheet's bottom edge equals the visual viewport's bottom, the page behind
cannot be scrolled while the sheet is open, and closing the sheet puts
the page back where it was.

A real iOS keyboard cannot be raised in a headless browser, so this
checks the geometry the package controls, not Safari itself.

Usage (Python with playwright installed):
    python test/e2e/keyboard_gap.py [--shots DIR]
Exit code 0 when every check passes in every browser.
"""
import argparse
import functools
import http.server
import pathlib
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
DIST = ROOT / "demo-dist"
W, H = 390, 844
KEYBOARD_TOP = 495  # visible height with the keyboard and its bar up

FAKE_KEYBOARD = """
(() => {
  const real = window.visualViewport;
  if (!real) return;
  const kb = { height: null, offsetTop: 0 };
  const fake = new EventTarget();
  for (const k of ["width", "offsetLeft", "pageLeft", "pageTop", "scale"]) {
    Object.defineProperty(fake, k, { get: () => real[k] });
  }
  Object.defineProperty(fake, "height", { get: () => kb.height ?? real.height });
  Object.defineProperty(fake, "offsetTop", { get: () => (kb.height == null ? real.offsetTop : kb.offsetTop) });
  for (const t of ["resize", "scroll"]) real.addEventListener(t, () => fake.dispatchEvent(new Event(t)));
  Object.defineProperty(window, "visualViewport", { configurable: true, get: () => fake });
  window.__keyboard = (height, offsetTop = 0) => {
    kb.height = height;
    kb.offsetTop = offsetTop;
    fake.dispatchEvent(new Event("resize"));
  };
})();
"""

DRAW_KEYBOARD = """
(top) => {
  const k = document.createElement("div");
  k.id = "__kb";
  k.textContent = "keyboard (simulated)";
  Object.assign(k.style, {
    position: "fixed", left: "0", right: "0", top: top + "px", bottom: "0",
    background: "#3a3a3c", color: "#fff", font: "16px system-ui",
    display: "flex", alignItems: "center", justifyContent: "center",
    zIndex: "9999", pointerEvents: "none",
  });
  document.documentElement.appendChild(k);
}
"""


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    handler = functools.partial(Quiet, directory=str(DIST))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def check(browser_type, url, shots):
    failures = []
    try:
        browser = browser_type.launch()
    except Exception as e:  # WebKit needs system libraries some hosts lack
        print(f"{browser_type.name}: skipped, it did not launch ({str(e).splitlines()[0]})")
        return None
    ctx = browser.new_context(viewport={"width": W, "height": H}, has_touch=True,
                              is_mobile=browser_type.name == "chromium", color_scheme="dark")
    page = ctx.new_page()
    page.add_init_script(FAKE_KEYBOARD)
    page.goto(url)
    page.wait_for_selector(".thumb-bar button")
    page.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)")
    page.wait_for_timeout(200)
    scrolled = page.evaluate("window.scrollY")
    if scrolled <= 0:
        failures.append("the demo page did not scroll; the check needs a scrolled page")

    page.click(".thumb-bar button")
    page.wait_for_selector("[data-periscope]")
    if shots:
        page.screenshot(path=str(shots / f"{browser_type.name}-390x844-keyboard-down.png"))

    page.click("[data-periscope] input")
    page.keyboard.type("profi")
    page.evaluate(f"window.__keyboard({KEYBOARD_TOP}, 0)")
    # What Safari does on focus in a scrollable page: scroll it.
    page.evaluate("window.scrollBy(0, 94)")
    page.wait_for_timeout(1200)

    geo = page.evaluate("""() => {
      const scrim = document.querySelector('[data-periscope]').getBoundingClientRect();
      const panel = document.querySelector('[data-periscope] [data-part="panel"]').getBoundingClientRect();
      const vv = window.visualViewport;
      return { scrimBottom: scrim.bottom, panelBottom: panel.bottom,
               vvBottom: vv.offsetTop + vv.height, scrollY: window.scrollY,
               keyboard: document.querySelector('[data-periscope]').dataset.keyboard };
    }""")
    if geo["keyboard"] != "up":
        failures.append(f"data-keyboard is {geo['keyboard']!r}, expected 'up'")
    for part in ("scrimBottom", "panelBottom"):
        if abs(geo[part] - geo["vvBottom"]) > 0.5:
            failures.append(f"{part} {geo[part]} != visual viewport bottom {geo['vvBottom']}")
    if geo["scrollY"] != 0:
        failures.append(f"the page behind scrolled to {geo['scrollY']} while the sheet was open")
    if shots:
        page.evaluate(DRAW_KEYBOARD, KEYBOARD_TOP)
        page.screenshot(path=str(shots / f"{browser_type.name}-390x844-keyboard-up.png"))
        page.evaluate("document.getElementById('__kb').remove()")

    page.evaluate("window.__keyboard(null)")
    page.click('[data-periscope] [data-part="close"]')
    page.wait_for_timeout(200)
    after = page.evaluate("window.scrollY")
    if abs(after - scrolled) > 1:
        failures.append(f"after close the page is at {after}, expected {scrolled}")

    browser.close()
    print(f"{browser_type.name}: {geo} scrolled-before={scrolled} after-close={after}")
    return [f"{browser_type.name}: {f}" for f in failures]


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
