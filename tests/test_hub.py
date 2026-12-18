"""Hub page (index.html): data rendering, layout and accessibility in every browser setup."""
import json
from pathlib import Path

from checks import keyboard_reaches_all, no_horizontal_overflow, tap_targets

DATA = json.loads((Path(__file__).resolve().parent.parent / "assets/missions.json").read_text(encoding="utf-8"))


def test_hub_renders_missions_board_and_checkpoints(open_page):
    page = open_page("")
    rows = page.locator("#mission-list > li.mission")
    assert rows.count() == len(DATA["missions"])
    for m, row in zip(DATA["missions"], rows.all()):
        assert m["tier"] in row.inner_text()
    total = sum(m["points"] for m in DATA["missions"])
    assert f"{total:,}" in page.locator("#board-caption").inner_text()
    box = page.locator("#board").bounding_box()
    assert box and box["width"] > 200 and box["height"] > 50
    assert page.locator(".legend li").count() == len(DATA["missions"])
    expected = sum(len(m["checkpoints"]) for m in DATA["missions"])
    assert page.locator("#cp-body tr").count() == max(expected, 1)
    if not expected:
        assert page.locator("#cp-body td.empty").count() == 1
    page.locator("#facts li a").wait_for()  # the test-report fact is read from docs/test-report.json


def test_hub_layout_targets_and_keyboard(open_page, setup):
    page = open_page("")
    assert page.locator("h1").count() == 1
    no_horizontal_overflow(page)
    tap_targets(page)
    if not setup.startswith("webkit"):  # mobile Safari has no Tab navigation for links
        seen, wanted = keyboard_reaches_all(page)
        assert seen >= wanted


def test_hub_fits_320px_wide(open_page, setup):
    if setup != "chromium-360":
        return  # one narrow-phone check is enough; the other setups cover their own widths
    page = open_page("")
    page.set_viewport_size({"width": 320, "height": 700})
    page.wait_for_timeout(300)
    no_horizontal_overflow(page)
