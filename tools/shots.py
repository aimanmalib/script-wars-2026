#!/usr/bin/env python3
"""Capture README screenshots of a mission from the real page (development only — not shipped).

    python3 tools/shots.py 04-logstream-50k --search timeout

Writes <mission>/assets/desktop-light.jpg, desktop-dark.jpg (Chromium 1280x800) and phone-dark.jpg (WebKit iPhone 13).
With --search, types the text into #q and presses Next match before the capture. Each --click selector is clicked and each --drag stroke drawn, in the order given.
Each --type "SELECTOR::TEXT[@FACTOR]" focuses the field, types TEXT key by key with the --rhythm gaps (ms, cycled,
multiplied by FACTOR) and presses Enter — real keystrokes, so pages that time typing see a real rhythm.
"""
from __future__ import annotations

import argparse
import functools
import http.server
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("mission")
    ap.add_argument("--search", default="")
    ap.add_argument("--click", dest="steps", action="append", default=[], type=lambda s: ("click", s),
                    help="CSS selector to click before the capture (repeatable, in order)")
    ap.add_argument("--drag", dest="steps", action="append", type=lambda s: ("drag", s),
                    help='"SEL1|SEL2|…": press on SEL1, glide the mouse through the others, release (in order with --click)')
    ap.add_argument("--prefix", default="", help="prefix for the output file names")
    ap.add_argument("--type", action="append", default=[], help='"SELECTOR::TEXT[@FACTOR]" typed with --rhythm, then Enter')
    ap.add_argument("--rhythm", default="120", help="comma-separated gaps in ms between keys for --type (cycled)")
    ap.add_argument("--wait", type=int, default=2500, help="ms to let the page stream before the capture")
    args = ap.parse_args()
    out = ROOT / args.mission / "assets"
    out.mkdir(exist_ok=True)

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_address[1]}/{args.mission}/"
    shots = [("desktop-light", "chromium", {"viewport": {"width": 1280, "height": 800}}, "light"),
             ("desktop-dark", "chromium", {"viewport": {"width": 1280, "height": 800}}, "dark"),
             ("phone-dark", "webkit", "iPhone 13", "dark")]
    with sync_playwright() as p:
        for name, engine, opts, scheme in shots:
            ctx_opts = dict(p.devices[opts]) if isinstance(opts, str) else dict(opts)
            ctx_opts.pop("default_browser_type", None)
            browser = getattr(p, engine).launch()
            page = browser.new_context(color_scheme=scheme, **ctx_opts).new_page()
            page.goto(url, wait_until="networkidle")
            page.wait_for_selector("html[data-ready]", timeout=20000)
            page.wait_for_timeout(args.wait)
            if args.search:
                page.locator("#q").fill(args.search)
                page.wait_for_timeout(400)
                page.locator("#next").click()
                page.wait_for_timeout(300)
            rhythm = [float(x) for x in args.rhythm.split(",")]
            for spec in args.type:
                sel, text = spec.split("::", 1)
                text, _, factor = text.partition("@")
                page.locator(sel).focus()
                for i, ch in enumerate(text):
                    if i:
                        page.wait_for_timeout(rhythm[(i - 1) % len(rhythm)] * float(factor or 1))
                    page.keyboard.type(ch)
                page.keyboard.press("Enter")
                page.wait_for_timeout(400)
            for kind, spec in args.steps:
                if kind == "click":
                    page.locator(spec).first.click()
                    page.wait_for_timeout(400)
                    continue
                page.locator(spec.split("|")[0]).first.evaluate("e => e.scrollIntoView({ block: 'center', behavior: 'instant' })")
                boxes = [page.locator(sel).first.bounding_box() for sel in spec.split("|")]
                pts = [(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2) for b in boxes]
                page.mouse.move(*pts[0])
                page.mouse.down()
                for pt in pts[1:]:
                    page.mouse.move(*pt, steps=4)
                page.mouse.up()
            page.screenshot(path=str(out / f"{args.prefix}{name}.jpg"), type="jpeg", quality=82, full_page=name.startswith("phone"))
            browser.close()
            print(out / f"{args.prefix}{name}.jpg")
    server.shutdown()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
