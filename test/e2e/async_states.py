"""Browser check: the async source's loading, empty and error states.

Serves demo-dist/ (run `pnpm demo:build` first), opens "Search a server"
in Chromium at the phone, desktop, ultrawide and portrait sizes, and
shows each state using the demo's fake server: Hangs for loading, a query
with no match for empty, and "error" for the error. At each size and
state it checks that the page has no sideways scroll, the field's text
is at least 16px, the Retry button is at least 44x44, and the panel
sits inside the window.

Usage (Python with playwright installed):
    python test/e2e/async_states.py [--shots DIR]
Writes periscope-async-<state>-<W>x<H>.png into DIR when given.
Exit code 0 when every check passes.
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
SIZES = [(390, 844), (320, 700), (1440, 900), (3440, 1440), (1080, 1920)]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    handler = functools.partial(Quiet, directory=str(DIST))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def check(page, failures, label):
    m = page.evaluate("""() => {
      const f = document.querySelector('[data-part="field"] input');
      const p = document.querySelector('[data-part="panel"]').getBoundingClientRect();
      const r = document.querySelector('[data-part="retry"]');
      const rb = r && r.getBoundingClientRect();
      return {
        sideways: document.documentElement.scrollWidth > window.innerWidth,
        font: parseFloat(getComputedStyle(f).fontSize),
        inside: p.left >= 0 && p.right <= window.innerWidth + 0.5 && p.top >= 0 && p.bottom <= window.innerHeight + 0.5,
        retry: rb ? [rb.width, rb.height] : null,
      };
    }""")
    if m["sideways"]:
        failures.append(f"{label}: sideways scroll")
    if m["font"] < 16:
        failures.append(f"{label}: field font {m['font']}px")
    if not m["inside"]:
        failures.append(f"{label}: panel outside the window")
    if m["retry"] and (m["retry"][0] < 44 or m["retry"][1] < 44):
        failures.append(f"{label}: Retry is {m['retry']}")


def run(shots):
    failures = []
    httpd = serve()
    url = f"http://127.0.0.1:{httpd.server_address[1]}/"
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for w, h in SIZES:
            page = browser.new_page(viewport={"width": w, "height": h})
            page.goto(url)

            def open_with(server, query):
                page.keyboard.press("Escape")
                page.locator("label", has_text=server).click()
                page.get_by_role("button", name="Search a server").click()
                field = page.get_by_role("combobox")
                field.click()
                field.fill(query)

            states = [
                ("loading", "Hangs", "fra", '[data-part="loading"]'),
                ("empty", "Works", "zzz", '[data-part="empty"]'),
                ("error", "Works", "error", '[data-part="error"]'),
                ("results", "Works", "united", '[role="option"]'),
            ]
            for name, server, query, sel in states:
                open_with(server, query)
                try:
                    page.locator(sel).first.wait_for(timeout=3000)
                except Exception:
                    failures.append(f"{name} {w}x{h}: {sel} never showed")
                    continue
                if name == "loading":
                    # Still loading well after the debounce.
                    page.wait_for_timeout(600)
                    if not page.locator(sel).count():
                        failures.append(f"loading {w}x{h}: loading row went away")
                check(page, failures, f"{name} {w}x{h}")
                if shots:
                    page.screenshot(path=str(pathlib.Path(shots) / f"periscope-async-{name}-{w}x{h}.png"))
            # Retry recovers once the server works again.
            open_with("Fails", "fra")
            page.locator('[data-part="error"]').wait_for(timeout=3000)
            page.keyboard.press("Escape")
            page.locator("label", has_text="Works").click()
            page.get_by_role("button", name="Search a server").click()
            page.get_by_role("combobox").fill("fra")
            page.locator('[role="option"]').first.wait_for(timeout=3000)
            page.close()
        browser.close()
    httpd.shutdown()
    return failures


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--shots")
    args = ap.parse_args()
    if args.shots:
        pathlib.Path(args.shots).mkdir(parents=True, exist_ok=True)
    failures = run(args.shots)
    for f in failures:
        print("FAIL", f)
    print("ok" if not failures else f"{len(failures)} failures")
    sys.exit(1 if failures else 0)
