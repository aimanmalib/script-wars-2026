#!/usr/bin/env python3
"""Capture PortalTab's README screenshots from the real page (development only — not shipped).

    python3 tools/shots_pair.py

Two Chromium windows of 03-portal-tab/ placed side by side with ?at=x,y, the ball caught mid-crossing, saved as one
image: assets/pair-light.jpg (windows level) and assets/pair-dark.jpg (right window 160 px lower). Plus
assets/phone-dark.jpg (WebKit iPhone 13, one window). Needs Pillow to join the two captures.
"""
from __future__ import annotations

import functools
import http.server
import io
import threading
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
MISSION = "03-portal-tab"
W, H, GAP = 640, 720, 12


def ready(page, url):
    page.goto(url, wait_until="networkidle")
    page.wait_for_selector("html[data-ready]")
    page.wait_for_function("portalTab.snapshot().balls.length === 1 && (portalTab.launch(0, 0), true)", timeout=5000)


def pair(p, base, scheme, dy, out):
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": W, "height": H}, color_scheme=scheme)
    a, b = ctx.new_page(), ctx.new_page()
    ready(a, f"{base}?at=0,0")
    b.goto(f"{base}?at={W},{dy}", wait_until="networkidle")
    b.wait_for_function("document.querySelector('#status').dataset.linked === 'true'")
    a.wait_for_function("document.querySelector('#status').dataset.linked === 'true'")
    # Slow ball whose centre crosses after ~0.3 s: the ghost in A and the ball in B meet at the edge.
    a.evaluate(f"portalTab.place({W - 12}, {H - 200 - dy}); portalTab.launch(40, 0)")
    b.wait_for_function("portalTab.snapshot().balls.length === 1", timeout=3000)
    b.wait_for_timeout(120)
    shots = [Image.open(io.BytesIO(pg.screenshot(type="png"))) for pg in (a, b)]
    canvas = Image.new("RGB", (W * 2 + GAP, H + abs(dy)), (40, 44, 44) if scheme == "dark" else (227, 225, 219))
    canvas.paste(shots[0], (0, 0))
    canvas.paste(shots[1], (W + GAP, dy))
    canvas.save(out, "JPEG", quality=82, optimize=True)
    browser.close()
    print(out)


def main() -> int:
    out = ROOT / MISSION / "assets"
    out.mkdir(exist_ok=True)

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_address[1]}/{MISSION}/"
    with sync_playwright() as p:
        pair(p, base, "light", 0, out / "pair-light.jpg")
        pair(p, base, "dark", 160, out / "pair-dark.jpg")
        browser = p.webkit.launch()
        opts = dict(p.devices["iPhone 13"])
        opts.pop("default_browser_type", None)
        page = browser.new_context(color_scheme="dark", **opts).new_page()
        page.goto(base, wait_until="networkidle")
        page.wait_for_selector("html[data-ready]")
        page.wait_for_function("portalTab.snapshot().balls.length === 1")
        page.evaluate("portalTab.place(innerWidth * 0.3, innerHeight - 170); portalTab.launch(260, -120)")
        page.wait_for_timeout(450)
        page.screenshot(path=str(out / "phone-dark.jpg"), type="jpeg", quality=82)
        browser.close()
        print(out / "phone-dark.jpg")
    server.shutdown()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
