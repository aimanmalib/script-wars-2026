"""Every page opened straight from disk (file://) shows its notice with zero console problems; over HTTP the notice
stays hidden and the page's ES module loads. Runs once per engine (Chromium 1280x800 and WebKit iPhone 13): the
module-level `setup` fixture below overrides the four-setup one in conftest, so no test is collected for a setup it
does not check."""
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
SKIP_DIRS = {"tests", "docs", "node_modules"}
PAGES = sorted(str(p.relative_to(ROOT)) for p in ROOT.rglob("index.html")
               if not any(part.startswith(".") or part in SKIP_DIRS for part in p.relative_to(ROOT).parts[:-1]))
ENGINES = ("chromium-1280", "webkit-iphone13")


@pytest.fixture(params=ENGINES, ids=ENGINES)
def setup(request):
    """One setup per engine is enough here; each page's layout is covered by its own tests."""
    return request.param


def test_pages_found():
    assert "index.html" in PAGES and "tools/contoh/index.html" in PAGES


@pytest.mark.parametrize("rel", PAGES)
def test_file_protocol_shows_notice(page, setup, rel):
    page.goto((ROOT / rel).as_uri(), wait_until="load")
    page.wait_for_timeout(200)
    assert page.evaluate("document.documentElement.hasAttribute('data-file')")
    assert page.locator(".file-notice").is_visible()
    assert page.locator("script[type=module]").count() == 0, "no module script may be requested from file://"


@pytest.mark.parametrize("rel", PAGES)
def test_http_hides_notice_and_loads_module(open_page, setup, rel):
    page = open_page(rel.removesuffix("index.html"))
    assert not page.evaluate("document.documentElement.hasAttribute('data-file')")
    assert page.locator(".file-notice").is_hidden()
    assert page.locator("script[type=module]").count() == 1
