#!/usr/bin/env python3
"""Capture the hub screenshots for the root README from the real page (development only — not shipped).

    python3 tools/shots_hub.py

Writes assets/shots/hub-light.jpg and hub-dark.jpg (top of the page, 1200x750) and hub-missions-light.jpg
(the mission list, 1200x750), all from Chromium.
"""
from __future__ import annotations

import functools
import http.server
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
VIEW = {"width": 1200, "height": 750}
SHOTS = [("hub-light", "light", None), ("hub-dark", "dark", None), ("hub-missions-light", "light", "#missions")]


def main() -> int:
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_address[1]}/"
    out = ROOT / "assets" / "shots"
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            for name, scheme, anchor in SHOTS:
                page = browser.new_page(viewport=VIEW, color_scheme=scheme)
                page.goto(url)
                page.locator("#mission-list img.m-shot").first.wait_for()
                if anchor:
                    page.locator(anchor).scroll_into_view_if_needed()
                    page.evaluate("sel => document.querySelector(sel).scrollIntoView()", anchor)
                    page.wait_for_function("() => [...document.images].every(i => i.complete)")
                page.wait_for_timeout(1500)  # the points board reveal runs for 0.9 s
                page.screenshot(path=str(out / f"{name}.jpg"), type="jpeg", quality=82)
                page.close()
                print(out / f"{name}.jpg")
            browser.close()
    finally:
        server.shutdown()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
