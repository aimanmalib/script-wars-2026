"""Shared fixtures for the browser tests (development only — not shipped with the missions).

Every test that takes `page` runs in four setups: Chromium at 1280x800, 768x1024 and 360x740, and WebKit with the
iPhone 13 profile. The repository is served locally under /script-wars-2026/ so relative paths are checked exactly
as GitHub Pages serves them. Any console error or warning, uncaught exception, failed request or HTTP status >= 400
fails the test that caused it.
"""
from __future__ import annotations

import functools
import http.server
import json
import os
import threading
from pathlib import Path

import pytest
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PREFIX = "/script-wars-2026/"
SETUPS = {
    "chromium-1280": ("chromium", {"viewport": {"width": 1280, "height": 800}}),
    "chromium-768": ("chromium", {"viewport": {"width": 768, "height": 1024}}),
    "chromium-360": ("chromium", {"viewport": {"width": 360, "height": 740}}),
    "webkit-iphone13": ("webkit", "iPhone 13"),
}
MIME = {".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
        ".json": "application/json", ".webmanifest": "application/manifest+json", ".md": "text/markdown"}


class _Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, **MIME}

    def translate_path(self, path):
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if not clean.startswith(PREFIX):
            return str(ROOT / "__outside_prefix__")  # anything outside the Pages subpath is a 404
        return super().translate_path("/" + clean[len(PREFIX):])

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass


class _Server(http.server.ThreadingHTTPServer):
    # The default listen backlog is 5. A mission page asks for ~10 modules at once; on a busy host the kernel then
    # refuses connections, a module fails to load and the page never reports ready. A deeper queue absorbs the burst.
    request_queue_size = 128
    daemon_threads = True


@pytest.fixture(scope="session")
def base_url():
    handler = functools.partial(_Handler, directory=str(ROOT))
    server = _Server(("127.0.0.1", 0), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield f"http://127.0.0.1:{server.server_address[1]}{PREFIX}"
    server.shutdown()


@pytest.fixture(scope="session")
def _pw():
    with sync_playwright() as p:
        yield p


@pytest.fixture(scope="session")
def _browsers(_pw):
    opened = {}
    yield lambda engine: opened.setdefault(engine, getattr(_pw, engine).launch())
    for b in opened.values():
        b.close()


@pytest.fixture(params=list(SETUPS), ids=list(SETUPS))
def setup(request):
    return request.param


class ConsoleLog(list):
    """Collects every problem a page reports; a test fails when this is non-empty at teardown."""

    def attach(self, page):
        page.on("console", lambda m: m.type in ("error", "warning") and self.append(f"console.{m.type}: {m.text}"))
        page.on("pageerror", lambda e: self.append(f"pageerror: {e}"))
        page.on("requestfailed", lambda r: self.append(f"requestfailed: {r.url} ({r.failure})"))
        page.on("response", lambda r: r.status >= 400 and self.append(f"HTTP {r.status}: {r.url}"))


@pytest.fixture
def console():
    return ConsoleLog()


@pytest.fixture
def page(request, setup, _pw, _browsers, console):
    engine, opts = SETUPS[setup]
    ctx_opts = dict(_pw.devices[opts]) if isinstance(opts, str) else dict(opts)
    ctx_opts.pop("default_browser_type", None)
    ctx = _browsers(engine).new_context(**ctx_opts)
    pg = ctx.new_page()
    console.attach(pg)
    request.node.user_properties.append(("setup", setup))
    yield pg
    pg.wait_for_timeout(50)
    ctx.close()
    request.node.user_properties.append(("console_problems", len(console)))
    assert not console, "console / network problems:\n" + "\n".join(console)


@pytest.fixture
def open_page(page, base_url):
    """open_page("tools/contoh/") → loads the URL under the Pages subpath and waits for the network to settle."""
    def _open(rel: str):
        page.goto(base_url + rel, wait_until="networkidle")
        return page
    return _open


# --- result capture for tools/uji.py (writes JSON when SW_RESULTS is set) ---------------------------------------
_RESULTS: list[dict] = []


def pytest_runtest_logreport(report):
    if report.when == "call" or (report.when == "setup" and report.outcome != "passed") or \
            (report.when == "teardown" and report.outcome == "failed"):
        props = dict(report.user_properties)
        _RESULTS.append({"nodeid": report.nodeid, "when": report.when, "outcome": report.outcome,
                         "setup": props.get("setup", ""), "console_problems": props.get("console_problems", 0),
                         "skip_reason": report.longrepr[2] if report.skipped and isinstance(report.longrepr, tuple) else ""})


def pytest_sessionfinish(session):
    out = os.environ.get("SW_RESULTS")
    if out:
        Path(out).write_text(json.dumps(_RESULTS, indent=1), encoding="utf-8")
